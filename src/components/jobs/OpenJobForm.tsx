"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { decodeEventLog, encodeFunctionData, isAddress as viemIsAddress, type Hex } from "viem";
import { CHAIN } from "@/config/brand";
import { CONTRACTS, CONTRACT_NAME, purseLive } from "@/config/contracts";
import { storageKey } from "@/config/storage";
import { PURSE_ABI } from "@/lib/abi";
import { capOf, hype, parseHype, specHashOf, ZERO } from "@/lib/purse";
import { CallPreview } from "@/components/tx/CallPreview";
import { TxStatus } from "@/components/tx/TxStatus";
import { useTx } from "@/components/tx/useTx";
import { StippleBudget } from "@/components/site/StippleBudget";
import { useWallet } from "@/components/wallet/WalletProvider";
import { useWalletModal } from "@/components/wallet/WalletButton";

const DRY_TARGET = "0x00000000000000000000000000000000004e5634";

/*
 * Open a job: reward and margin set the cap (shown live), the operator funds up to the cap in HYPE, names the agent key and
 * the providers it may pay, and a deadline. The description stays in this browser; only its keccak256 goes on chain.
 */
export function OpenJobForm() {
  const w = useWallet();
  const { open: openWallet } = useWalletModal();
  const tx = useTx();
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
    const r = parseHype(reward);
    const m = parseHype(margin);
    const f = parseHype(fund);
    const p = parseHype(perSpend);
    const h = Number(hours);
    if (r === null || r === 0n) errors.push("Reward must be a HYPE amount above zero.");
    if (m === null) errors.push("Margin must be a HYPE amount.");
    if (f === null) errors.push("Funding must be a HYPE amount (0 is allowed: fund later).");
    if (p === null) errors.push("Per-spend limit must be a HYPE amount (0 = none).");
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
      token: ZERO,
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
  }, [reward, margin, fund, perSpend, hours, agent, providers, spec, now]);

  const submit = async () => {
    if (!v.data || !purseLive()) return;
    if (!w.address) return openWallet();
    // The deadline counts from the moment of sending, not from when the page opened.
    const fresh = { ...v.params, deadline: BigInt(Math.floor(Date.now() / 1000) + Math.round(Number(hours) * 3600)) };
    const data = encodeFunctionData({ abi: PURSE_ABI, functionName: "openJob", args: [fresh, v.providers as Hex[]] });
    const r = await tx.send({ to: CONTRACTS.purse, data, value: v.params.fundAmount });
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

  const n = (x: bigint | null) => (x === null ? 0 : Number(x) / 1e18);
  return (
    <div className="feat" style={{ alignItems: "start" }} data-testid="open-job">
      <div style={{ display: "grid", gap: 14 }}>
        <label className="field">
          <span>What the job is (kept in this browser; its keccak256 goes on chain)</span>
          <textarea className="input" value={spec} onChange={(e) => setSpec(e.target.value)} rows={3} data-testid="oj-spec" />
        </label>
        <div className="grid2">
          <label className="field">
            <span>Reward the job pays (HYPE)</span>
            <input className="input" inputMode="decimal" value={reward} onChange={(e) => setReward(e.target.value)} data-testid="oj-reward" />
          </label>
          <label className="field">
            <span>Margin to keep (HYPE)</span>
            <input className="input" inputMode="decimal" value={margin} onChange={(e) => setMargin(e.target.value)} data-testid="oj-margin" />
          </label>
          <label className="field">
            <span>Fund now (HYPE, up to the cap)</span>
            <input className="input" inputMode="decimal" value={fund} onChange={(e) => setFund(e.target.value)} data-testid="oj-fund" />
          </label>
          <label className="field">
            <span>Per-spend limit (HYPE, 0 = none)</span>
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
          This form opens HYPE jobs. The contract also takes ERC-20 jobs (fee-on-transfer tokens are refused); see the SDK page for that call.
        </p>
      </div>

      <div style={{ position: "sticky", top: 88 }}>
        <div className="card">
          <p className="card-title">
            Job preview <span className="tag">{CHAIN.name}</span>
          </p>
          <div style={{ position: "relative", height: 110, border: "1px solid var(--hair)" }}>
            <StippleBudget reward={n(v.reward)} cap={n(v.cap)} used={n(v.fund)} />
          </div>
          <dl className="kv" style={{ marginTop: 14 }}>
            <dt>Spending cap</dt>
            <dd data-testid="oj-cap">{v.cap === null ? "—" : `${hype(v.cap)} HYPE`}</dd>
            <dt>Escrow at open</dt>
            <dd>{v.fund === null ? "—" : `${hype(v.fund)} HYPE`}</dd>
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
          <button
            type="button"
            className="btn btn-solid"
            style={{ width: "100%", marginTop: 14 }}
            disabled={!purseLive() || !!v.errors.length || tx.busy}
            onClick={submit}
            data-testid="oj-submit"
          >
            {!w.address && purseLive() ? "Connect a wallet to open" : `Open job${v.fund && v.fund > 0n ? ` and escrow ${hype(v.fund)} HYPE` : ""}`}
          </button>
          <TxStatus state={tx.state} doneText="Job opened." />
          {openedId ? (
            <p style={{ marginTop: 8 }}>
              <Link href={`/jobs/${openedId}`} className="btn btn-light btn-sm" data-testid="oj-opened">
                Go to job #{openedId}
              </Link>
            </p>
          ) : null}
          <CallPreview
            to={purseLive() ? CONTRACTS.purse : `${DRY_TARGET} (placeholder until deployed)`}
            fn="openJob((token,agent,reward,minMargin,maxPerSpend,deadline,specHash,fundAmount), providers)"
            args={{ ...v.params, providers: v.providers }}
            value={v.params.fundAmount}
            data={v.data}
            note="Gas and fees are estimated from the chain and your HYPE balance is checked before the wallet opens."
          />
        </div>
      </div>
    </div>
  );
}
