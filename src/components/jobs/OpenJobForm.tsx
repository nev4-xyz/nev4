"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { decodeEventLog, encodeFunctionData, isAddress as viemIsAddress, type Hex } from "viem";
import { CHAIN } from "@/config/brand";
import { CONTRACTS, CONTRACT_NAME, purseLive } from "@/config/contracts";
import { storageKey } from "@/config/storage";
import { PURSE_ABI } from "@/lib/abi";
import { read } from "@/lib/client";
import { ERC20_ABI, erc20FundingPlan } from "@/lib/erc20";
import { amountText, capOf, FORM_ASSETS, parseAmountText, specHashOf, ZERO, type FormAsset } from "@/lib/purse";
import { CallPreview } from "@/components/tx/CallPreview";
import { TxStatus } from "@/components/tx/TxStatus";
import { useTx } from "@/components/tx/useTx";
import { StippleBudget } from "@/components/site/StippleBudget";
import { useWallet } from "@/components/wallet/WalletProvider";
import { useWalletModal } from "@/components/wallet/WalletButton";

const DRY_TARGET = "0x00000000000000000000000000000000004e5634";

/*
 * Open a job: reward and margin set the cap (shown live), the operator funds up to the cap in HYPE or USDC, names the agent
 * key and the providers it may pay, and a deadline. The description stays in this browser; only its keccak256 goes on chain.
 * A USDC job takes two transactions when the purse's allowance is short: approve exactly the funding amount, then openJob
 * (which pulls it with transferFrom). A HYPE job sends the funding as the transaction value.
 */
export function OpenJobForm() {
  const w = useWallet();
  const { open: openWallet } = useWalletModal();
  const tx = useTx();
  const approveTx = useTx();
  const [asset, setAsset] = useState<FormAsset>("HYPE");
  const A = FORM_ASSETS[asset];
  const native = A.token === ZERO;
  const [usdc, setUsdc] = useState<{ owner: string; balance: bigint; allowance: bigint } | null>(null);
  const [spec, setSpec] = useState("Summarise the week's governance posts for client X; buy the dataset and up to two GPU runs.");
  const [reward, setReward] = useState("0.1");
  const [margin, setMargin] = useState("0.03");
  const [fund, setFund] = useState("0.07");
  const [perSpend, setPerSpend] = useState("0");
  const [hours, setHours] = useState("72");
  const [agent, setAgent] = useState("");
  const [providers, setProviders] = useState("");
  const [openedId, setOpenedId] = useState<number | null>(null);
  const [now] = useState(() => Math.floor(Date.now() / 1000));

  const v = useMemo(() => {
    const errors: string[] = [];
    const amt = (t: string) => parseAmountText(t, A.decimals);
    const r = amt(reward);
    const m = amt(margin);
    const f = amt(fund);
    const p = amt(perSpend);
    const h = Number(hours);
    const unit = `${A.symbol} amount${A.decimals < 18 ? ` (at most ${A.decimals} decimals)` : ""}`;
    if (r === null || r === 0n) errors.push(`Reward must be a ${unit} above zero.`);
    if (m === null) errors.push(`Margin must be a ${unit}.`);
    if (f === null) errors.push(`Funding must be a ${unit} (0 is allowed: fund later).`);
    if (p === null) errors.push(`Per-spend limit must be a ${unit} (0 = none).`);
    if (!Number.isFinite(h) || h < 1 || h > 24 * 366) errors.push("Deadline: between 1 hour and 366 days from now.");
    let cap: bigint | null = null;
    if (r !== null && m !== null) {
      if (m > r) errors.push("The margin to keep cannot be larger than the reward.");
      else cap = capOf(r, m);
    }
    if (cap !== null && f !== null && f > cap) errors.push("Funding cannot be above the cap (the purse refuses it).");
    const a = agent.trim();
    if (a && !viemIsAddress(a)) errors.push("Agent key: a 0x address, or empty to set it later.");
    const list = providers
      .split(/[\s,]+/)
      .map((x) => x.trim())
      .filter(Boolean);
    const bad = list.filter((x) => !viemIsAddress(x));
    if (bad.length) errors.push(`Not an address: ${bad[0].slice(0, 20)}`);
    const uniq = [...new Set(list.map((x) => x.toLowerCase()))];
    if (uniq.length > 16) errors.push("At most 16 providers when opening (add more later).");
    if (uniq.length === 0) errors.push("Add at least one provider the agent may pay (data seller, compute host…).");
    if (!spec.trim()) errors.push("Describe the job (kept in your browser; only its hash goes on chain).");
    const deadline = BigInt(now + Math.round(h * 3600));
    const params = {
      token: A.token as Hex,
      agent: (a || ZERO) as Hex,
      reward: r ?? 0n,
      minMargin: m ?? 0n,
      maxPerSpend: p ?? 0n,
      deadline,
      specHash: specHashOf(spec),
      fundAmount: f ?? 0n,
    };
    let data: Hex | null = null;
    if (!errors.length) data = encodeFunctionData({ abi: PURSE_ABI, functionName: "openJob", args: [params, uniq as Hex[]] });
    return { errors, cap, params, providers: uniq, data, reward: r, fund: f };
  }, [reward, margin, fund, perSpend, hours, agent, providers, spec, now, A]);

  // USDC path: the connected wallet's balance and the purse's allowance, read from the chain (re-read after each approve and
  // open by bumping `reads`).
  const owner = w.address;
  const [reads, setReads] = useState(0);
  const loadUsdc = useCallback(() => setReads((n) => n + 1), []);
  useEffect(() => {
    if (native || !owner || !purseLive()) return;
    let live = true;
    Promise.all([
      read<bigint>({ to: A.token, abi: ERC20_ABI, fn: "balanceOf", args: [owner as Hex] }),
      read<bigint>({ to: A.token, abi: ERC20_ABI, fn: "allowance", args: [owner as Hex, CONTRACTS.purse as Hex] }),
    ]).then(
      ([balance, allowance]) => live && setUsdc({ owner: owner.toLowerCase(), balance, allowance }),
      () => live && setUsdc(null),
    );
    return () => {
      live = false;
    };
  }, [native, owner, A.token, reads]);
  const usdcNow = usdc && owner && usdc.owner === owner.toLowerCase() ? usdc : null;
  const plan = native ? null : erc20FundingPlan(v.fund ?? 0n, usdcNow?.balance ?? null, usdcNow?.allowance ?? null);
  const approveData =
    plan?.step === "approve" ? encodeFunctionData({ abi: ERC20_ABI, functionName: "approve", args: [CONTRACTS.purse as Hex, plan.approve] }) : null;
  const blockedByToken = !native && !!w.address && plan !== null && plan.step !== "ready";

  const approve = async () => {
    if (!approveData || !purseLive()) return;
    if (!w.address) return openWallet();
    const r = await approveTx.send({ to: A.token, data: approveData });
    if (r?.ok) loadUsdc();
  };

  const submit = async () => {
    if (!v.data || !purseLive()) return;
    if (!w.address) return openWallet();
    if (blockedByToken) return;
    // The deadline counts from the moment of sending, not from when the page opened.
    const fresh = { ...v.params, deadline: BigInt(Math.floor(Date.now() / 1000) + Math.round(Number(hours) * 3600)) };
    const data = encodeFunctionData({ abi: PURSE_ABI, functionName: "openJob", args: [fresh, v.providers as Hex[]] });
    const r = await tx.send({ to: CONTRACTS.purse, data, value: native ? v.params.fundAmount : 0n });
    if (!native) loadUsdc();
    if (!r || !r.ok) return;
    for (const l of r.logs) {
      try {
        const ev = decodeEventLog({ abi: PURSE_ABI, data: l.data as Hex, topics: l.topics as [Hex, ...Hex[]] });
        if (ev.eventName === "JobOpened") {
          const id = Number((ev.args as { jobId: bigint }).jobId);
          setOpenedId(id);
          try {
            localStorage.setItem(storageKey("spec", String(id)), spec.trim());
          } catch {
            // storage may be off; the hash is on chain either way
          }
        }
      } catch {
        // other contract's log
      }
    }
  };

  const n = (x: bigint | null) => (x === null ? 0 : Number(x) / 10 ** A.decimals);
  const show = (x: bigint) => amountText(A.token, x);
  const fundText = v.fund && v.fund > 0n ? show(v.fund) : null;
  return (
    <div className="feat" style={{ alignItems: "start" }} data-testid="open-job">
      <div style={{ display: "grid", gap: 14 }}>
        <fieldset className="field" style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
          <legend style={{ padding: 0, marginBottom: 6 }}>
            <span>Asset the job is paid and funded in</span>
          </legend>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }} role="radiogroup" aria-label="Job asset">
            {(Object.keys(FORM_ASSETS) as FormAsset[]).map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={asset === k}
                className={`btn btn-sm ${asset === k ? "btn-solid" : "btn-outline"}`}
                onClick={() => {
                  setAsset(k);
                  tx.reset();
                  approveTx.reset();
                  setOpenedId(null);
                }}
                data-testid={`oj-asset-${k.toLowerCase()}`}
              >
                {k === "HYPE" ? "HYPE (native)" : "USDC"}
              </button>
            ))}
          </div>
        </fieldset>
        <label className="field">
          <span>What the job is (kept in this browser; its keccak256 goes on chain)</span>
          <textarea className="input" value={spec} onChange={(e) => setSpec(e.target.value)} rows={3} data-testid="oj-spec" />
        </label>
        <div className="grid2">
          <label className="field">
            <span>Reward the job pays ({A.symbol})</span>
            <input className="input" inputMode="decimal" value={reward} onChange={(e) => setReward(e.target.value)} data-testid="oj-reward" />
          </label>
          <label className="field">
            <span>Margin to keep ({A.symbol})</span>
            <input className="input" inputMode="decimal" value={margin} onChange={(e) => setMargin(e.target.value)} data-testid="oj-margin" />
          </label>
          <label className="field">
            <span>Fund now ({A.symbol}, up to the cap)</span>
            <input className="input" inputMode="decimal" value={fund} onChange={(e) => setFund(e.target.value)} data-testid="oj-fund" />
          </label>
          <label className="field">
            <span>Per-spend limit ({A.symbol}, 0 = none)</span>
            <input className="input" inputMode="decimal" value={perSpend} onChange={(e) => setPerSpend(e.target.value)} data-testid="oj-perspend" />
          </label>
          <label className="field">
            <span>Deadline (hours from now)</span>
            <input className="input" inputMode="numeric" value={hours} onChange={(e) => setHours(e.target.value)} data-testid="oj-hours" />
          </label>
          <label className="field">
            <span>Agent key (address that may spend)</span>
            <input className="input" value={agent} placeholder="0x… or empty" onChange={(e) => setAgent(e.target.value)} data-testid="oj-agent" />
          </label>
        </div>
        {w.address ? (
          <button type="button" className="btn btn-outline btn-sm btn-wrap" style={{ justifySelf: "start" }} onClick={() => setAgent(w.address!)} data-testid="oj-use-connected">
            Use my connected address as the agent key
          </button>
        ) : null}
        <label className="field">
          <span>Providers the agent may pay (one address per line, up to 16)</span>
          <textarea className="input mono" style={{ fontFamily: "var(--font-mono)", fontSize: 13 }} value={providers} placeholder={"0x…\n0x…"} onChange={(e) => setProviders(e.target.value)} rows={3} data-testid="oj-providers" />
        </label>
        <p className="hint">
          {native
            ? "A HYPE job sends the funding with the transaction. USDC jobs use the USDC choice above."
            : `USDC on ${CHAIN.name} (${A.token}), 6 decimals. Funding a USDC job is two steps: approve the purse for exactly the funding amount, then open the job, which pulls it from your wallet. Gas is paid in HYPE.`}{" "}
          Other ERC-20 tokens (fee-on-transfer tokens are refused) can be used through the SDK call.
        </p>
      </div>

      <div style={{ position: "sticky", top: 88 }}>
        <div className="card">
          <p className="card-title">
            Job preview <span className="tag">{CHAIN.name}</span> <span className="tag" data-testid="oj-asset">{A.symbol}</span>
          </p>
          <div style={{ position: "relative", height: 110, border: "1px solid var(--hair)" }}>
            <StippleBudget reward={n(v.reward)} cap={n(v.cap)} used={n(v.fund)} />
          </div>
          <dl className="kv" style={{ marginTop: 14 }}>
            <dt>Spending cap</dt>
            <dd data-testid="oj-cap">{v.cap === null ? "—" : show(v.cap)}</dd>
            <dt>Escrow at open</dt>
            <dd>{v.fund === null ? "—" : show(v.fund)}</dd>
            {!native && w.address && purseLive() ? (
              <>
                <dt>Your USDC</dt>
                <dd data-testid="oj-token-balance">{usdcNow ? show(usdcNow.balance) : "reading…"}</dd>
                <dt>Approved for the purse</dt>
                <dd data-testid="oj-allowance">{usdcNow ? show(usdcNow.allowance) : "reading…"}</dd>
              </>
            ) : null}
            <dt>Providers</dt>
            <dd>{v.providers.length}</dd>
            <dt>Agent key</dt>
            <dd>{agent.trim() ? `${agent.trim().slice(0, 8)}…` : "set later"}</dd>
          </dl>
          {v.errors.length ? (
            <ul className="hint bad" style={{ margin: "14px 0 0", paddingLeft: 18 }} data-testid="oj-errors">
              {v.errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          ) : null}
          {!purseLive() ? (
            <p className="callout warn" style={{ marginTop: 14 }} data-testid="oj-not-deployed">
              {CONTRACT_NAME} is not deployed on {CHAIN.name} yet, so the Open button is off. The call preview below shows the exact call it will send.
            </p>
          ) : null}
          {!native && fundText && !v.errors.length ? (
            <ol className="hint" style={{ margin: "14px 0 0", paddingLeft: 18 }} data-testid="oj-steps">
              <li>
                Approve: allow {CONTRACT_NAME} to pull exactly {fundText}
                {plan?.step === "ready" ? " (done: the allowance covers it)" : plan?.step === "approve" ? " (needed now)" : ""}.
              </li>
              <li>Open job: the purse pulls {fundText} into this job&apos;s escrow.</li>
            </ol>
          ) : null}
          {plan?.step === "short" ? (
            <p className="hint bad" style={{ marginTop: 10 }} data-testid="oj-short">
              Your wallet holds {show(usdcNow!.balance)}, {show(plan.short)} less than the funding. Lower the funding (0 is allowed: fund later) or add USDC.
            </p>
          ) : null}
          {!native && fundText ? (
            <button
              type="button"
              className={`btn ${plan?.step === "approve" ? "btn-solid" : "btn-outline"}`}
              style={{ width: "100%", marginTop: 14 }}
              disabled={!purseLive() || !!v.errors.length || approveTx.busy || !w.address || plan?.step !== "approve"}
              onClick={approve}
              data-testid="oj-approve"
            >
              {plan?.step === "ready" ? `1. Approved ${fundText}` : `1. Approve ${fundText}`}
            </button>
          ) : null}
          {!native ? <TxStatus state={approveTx.state} doneText="Approved." /> : null}
          <button
            type="button"
            className="btn btn-solid"
            style={{ width: "100%", marginTop: 14 }}
            disabled={!purseLive() || !!v.errors.length || tx.busy || blockedByToken}
            onClick={submit}
            data-testid="oj-submit"
          >
            {!w.address && purseLive()
              ? "Connect a wallet to open"
              : `${!native && fundText ? "2. " : ""}Open job${fundText ? ` and escrow ${fundText}` : ""}`}
          </button>
          <TxStatus state={tx.state} doneText="Job opened." />
          {openedId ? (
            <p style={{ marginTop: 8 }}>
              <Link href={`/jobs/${openedId}`} className="btn btn-light btn-sm" data-testid="oj-opened">
                Go to job #{openedId}
              </Link>
            </p>
          ) : null}
          {approveData ? (
            <CallPreview
              to={A.token}
              fn="approve(spender, amount)"
              args={{ spender: CONTRACTS.purse, amount: plan?.step === "approve" ? plan.approve : 0n }}
              data={approveData}
              note="Step 1: the exact allowance, no more than this job's funding."
              label="the approve call (step 1)"
            />
          ) : null}
          <CallPreview
            to={purseLive() ? CONTRACTS.purse : `${DRY_TARGET} (placeholder until deployed)`}
            fn="openJob((token,agent,reward,minMargin,maxPerSpend,deadline,specHash,fundAmount), providers)"
            args={{ ...v.params, providers: v.providers }}
            label={approveData ? "the openJob call (step 2)" : "the exact call"}
            value={native ? v.params.fundAmount : 0n}
            data={v.data}
            note={
              native
                ? "Gas and fees are estimated from the chain and your HYPE balance is checked before the wallet opens."
                : "No HYPE value: the purse pulls fundAmount in USDC with transferFrom. Gas is estimated from the chain; your USDC balance and allowance are read before the button turns on."
            }
          />
        </div>
      </div>
    </div>
  );
}
