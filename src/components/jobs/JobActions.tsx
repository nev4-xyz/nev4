"use client";

import { useState } from "react";
import { encodeFunctionData, isAddress as viemIsAddress, keccak256, parseUnits, stringToBytes, type Hex } from "viem";
import { CONTRACTS } from "@/config/contracts";
import { PURSE_ABI } from "@/lib/abi";
import { explain, read } from "@/lib/client";
import { KIND, KNOWN_TOKENS, amountText, memoToBytes32, reasonWords, spendOutcome, ZERO, type JobView } from "@/lib/purse";
import { CallPreview } from "@/components/tx/CallPreview";
import { TxStatus } from "@/components/tx/TxStatus";
import { useTx } from "@/components/tx/useTx";
import { useWallet } from "@/components/wallet/WalletProvider";
import { useWalletModal } from "@/components/wallet/WalletButton";

/** Parses a typed amount in the job's asset (decimals of a known token, raw units otherwise). */
function parseAmount(token: string, text: string): bigint | null {
  const t = text.trim().replace(/,/g, "");
  const k = KNOWN_TOKENS[token.toLowerCase()];
  if (!k) return /^\d{1,38}$/.test(t) ? BigInt(t) : null;
  if (!/^\d{1,12}(\.\d{0,18})?$/.test(t)) return null;
  try {
    return parseUnits(t, k.decimals);
  } catch {
    return null;
  }
}

const same = (a?: string | null, b?: string | null) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

/*
 * Writes on one job, grouped by who may make them. The panels follow the connected wallet: the operator sees fund, withdraw,
 * agent key, providers, cap and close; the agent key sees spend; everyone sees pay reward. Every write shows its exact call.
 */
export function JobActions({ job, allowed }: { job: JobView; allowed: string[] }) {
  const w = useWallet();
  const { open } = useWalletModal();
  const isOp = same(w.address, job.operator);
  const isAgent = same(w.address, job.agent);
  const native = job.token.toLowerCase() === ZERO;
  const closed = job.status !== "Open";
  return (
    <section className="panel" data-testid="job-actions">
      <h2 className="h3">Act on this job</h2>
      <p className="hint" style={{ marginTop: 6 }}>
        {w.address
          ? `Connected as ${isOp ? "the operator" : isAgent ? "the agent key" : "another address"}${isOp && isAgent ? " (also the agent key)" : ""}.`
          : "Connect the operator's or the agent's wallet to act. Paying the reward is open to anyone."}
        {!w.address ? (
          <>
            {" "}
            <button type="button" className="btn btn-outline btn-sm" onClick={open}>
              Connect
            </button>
          </>
        ) : null}
      </p>
      <div className="grid2" style={{ marginTop: 16, alignItems: "start" }}>
        {!closed ? <SpendBox job={job} allowed={allowed} enabled={isAgent} /> : null}
        {isOp ? <OperatorBox job={job} native={native} closed={closed} /> : null}
        <RewardBox job={job} native={native} />
      </div>
    </section>
  );
}

function SpendBox({ job, allowed, enabled }: { job: JobView; allowed: string[]; enabled: boolean }) {
  const w = useWallet();
  const tx = useTx();
  const [provider, setProvider] = useState(allowed[0] ?? "");
  const [amount, setAmount] = useState("");
  const [kind, setKind] = useState(0);
  const [memo, setMemo] = useState("");
  const [check, setCheck] = useState<{ bits: number; for: string } | null>(null);
  const [checkErr, setCheckErr] = useState<string | null>(null);
  const amt = parseAmount(job.token, amount);
  const ok = viemIsAddress(provider) && amt !== null;
  const data = ok ? encodeFunctionData({ abi: PURSE_ABI, functionName: "spend", args: [BigInt(job.id), provider as Hex, amt!, kind, memoToBytes32(memo)] }) : null;
  const key = `${provider}:${amount}:${w.address}`;
  const runCheck = async () => {
    if (!ok) return;
    try {
      const bits = await read<number>({ to: CONTRACTS.purse, abi: PURSE_ABI, fn: "checkSpend", args: [BigInt(job.id), (w.address ?? job.agent) as Hex, provider as Hex, amt!] });
      setCheck({ bits: Number(bits), for: key });
      setCheckErr(null);
    } catch (e) {
      setCheck(null);
      setCheckErr(explain(e));
    }
  };
  const outcome = check && check.for === key ? spendOutcome(check.bits) : null;
  return (
    <div className="card" data-testid="spend-box">
      <p className="card-title">
        Spend <span className="tag">agent key</span>
      </p>
      <div style={{ display: "grid", gap: 10 }}>
        <label className="field">
          <span>Provider</span>
          {allowed.length ? (
            <select className="input" value={provider} onChange={(e) => setProvider(e.target.value)} data-testid="sp-provider">
              {allowed.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          ) : (
            <input className="input" value={provider} onChange={(e) => setProvider(e.target.value)} placeholder="0x…" data-testid="sp-provider" />
          )}
        </label>
        <div className="grid2">
          <label className="field">
            <span>Amount ({KNOWN_TOKENS[job.token.toLowerCase()]?.symbol ?? "units"})</span>
            <input className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} data-testid="sp-amount" />
          </label>
          <label className="field">
            <span>Kind</span>
            <select className="input" value={kind} onChange={(e) => setKind(Number(e.target.value))} data-testid="sp-kind">
              {KIND.map((k, i) => (
                <option key={k} value={i}>
                  {k}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="field">
          <span>Memo (≤ 31 characters, or a 0x invoice hash)</span>
          <input className="input" value={memo} onChange={(e) => setMemo(e.target.value)} data-testid="sp-memo" />
        </label>
        <button type="button" className="btn btn-outline btn-sm" disabled={!ok} onClick={runCheck} data-testid="sp-check">
          checkSpend() first
        </button>
        {checkErr ? <p className="hint bad">{checkErr}</p> : null}
        {outcome ? (
          <p className={`hint ${outcome === "pay" ? "good" : outcome === "hold" ? "warn" : "bad"}`} data-testid="sp-outcome">
            {outcome === "pay" ? "It would be paid." : outcome === "hold" ? `It would be held, not paid: ${reasonWords(check!.bits).join("; ")}.` : `It would revert: ${reasonWords(check!.bits).join("; ")}.`}
          </p>
        ) : null}
        <button type="button" className="btn btn-solid" disabled={!enabled || !ok || tx.busy || outcome === "revert"} onClick={() => data && tx.send({ to: CONTRACTS.purse, data })} data-testid="sp-send">
          {enabled ? "Send spend" : "Only the agent key can spend"}
        </button>
        <TxStatus state={tx.state} doneText="Spend recorded (paid or held: see the ledger)." />
        <CallPreview to={CONTRACTS.purse} fn="spend(job, provider, amount, kind, memo)" args={{ job: job.id, provider, amount: amt ?? "", kind: KIND[kind], memo: memoToBytes32(memo) }} data={data} />
      </div>
    </div>
  );
}

function OperatorBox({ job, native, closed }: { job: JobView; native: boolean; closed: boolean }) {
  const tx = useTx();
  const [amount, setAmount] = useState("");
  const [agent, setAgent] = useState("");
  const [prov, setProv] = useState("");
  const [status, setStatus] = useState(1);
  const [declared, setDeclared] = useState("0");
  const [result, setResult] = useState("");
  const [last, setLast] = useState<{ fn: string; args: Record<string, unknown>; data: string | null; value?: bigint } | null>(null);
  const id = BigInt(job.id);
  const amt = parseAmount(job.token, amount);
  const go = (fn: string, args: readonly unknown[], shown: Record<string, unknown>, value?: bigint) => {
    try {
      const data = encodeFunctionData({ abi: PURSE_ABI, functionName: fn, args } as never);
      setLast({ fn, args: shown, data, value });
      return tx.send({ to: CONTRACTS.purse, data, value });
    } catch {
      setLast({ fn, args: shown, data: null });
      return null;
    }
  };
  return (
    <div className="card" data-testid="operator-box">
      <p className="card-title">
        Operator <span className="tag">you opened it</span>
      </p>
      <div style={{ display: "grid", gap: 10 }}>
        <label className="field">
          <span>Amount ({KNOWN_TOKENS[job.token.toLowerCase()]?.symbol ?? "units"})</span>
          <input className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} data-testid="op-amount" />
        </label>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {!closed ? (
            <button type="button" className="btn btn-outline btn-sm" disabled={amt === null || !native || tx.busy} onClick={() => go("fund", [id, amt!], { job: job.id, amount: amt }, amt!)} data-testid="op-fund">
              Fund
            </button>
          ) : null}
          <button type="button" className="btn btn-outline btn-sm" disabled={amt === null || tx.busy} onClick={() => go("withdraw", [id, amt!], { job: job.id, amount: amt })} data-testid="op-withdraw">
            Withdraw unspent
          </button>
          {!closed ? (
            <button type="button" className="btn btn-outline btn-sm" disabled={amt === null || tx.busy} onClick={() => go("lowerCap", [id, amt!], { job: job.id, newCap: amt })} data-testid="op-cap">
              Lower cap to this
            </button>
          ) : null}
        </div>
        {!native ? <p className="hint">Funding an ERC-20 job needs an approve first; use the SDK call for that. Escrow on hand: {amountText(job.token, job.balance)}.</p> : null}
        {!closed ? (
          <>
            <label className="field">
              <span>Agent key (empty = revoke)</span>
              <input className="input" value={agent} onChange={(e) => setAgent(e.target.value)} placeholder="0x…" data-testid="op-agent" />
            </label>
            <button type="button" className="btn btn-outline btn-sm" disabled={(agent.trim() !== "" && !viemIsAddress(agent.trim())) || tx.busy} onClick={() => go("setAgent", [id, (agent.trim() || ZERO) as Hex], { job: job.id, agent: agent.trim() || ZERO })} data-testid="op-setagent">
              {agent.trim() ? "Set agent key" : "Revoke agent key"}
            </button>
            <label className="field">
              <span>Provider address</span>
              <input className="input" value={prov} onChange={(e) => setProv(e.target.value)} placeholder="0x…" data-testid="op-provider" />
            </label>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="btn btn-outline btn-sm" disabled={!viemIsAddress(prov.trim()) || tx.busy} onClick={() => go("setProvider", [id, prov.trim() as Hex, true], { job: job.id, provider: prov.trim(), allowed: true })}>
                Allow
              </button>
              <button type="button" className="btn btn-outline btn-sm" disabled={!viemIsAddress(prov.trim()) || tx.busy} onClick={() => go("setProvider", [id, prov.trim() as Hex, false], { job: job.id, provider: prov.trim(), allowed: false })}>
                Remove
              </button>
            </div>
            <div className="grid2">
              <label className="field">
                <span>Close as</span>
                <select className="input" value={status} onChange={(e) => setStatus(Number(e.target.value))} data-testid="op-status">
                  <option value={1}>Succeeded</option>
                  <option value={2}>Failed</option>
                  <option value={3}>Cancelled</option>
                </select>
              </label>
              <label className="field">
                <span>Reward received elsewhere</span>
                <input className="input" inputMode="decimal" value={declared} onChange={(e) => setDeclared(e.target.value)} data-testid="op-declared" />
              </label>
            </div>
            <label className="field">
              <span>Result note (hashed)</span>
              <input className="input" value={result} onChange={(e) => setResult(e.target.value)} placeholder="e.g. report delivered, link…" />
            </label>
            <button
              type="button"
              className="btn btn-light btn-sm"
              disabled={parseAmount(job.token, declared) === null || tx.busy}
              onClick={() => go("close", [id, status, parseAmount(job.token, declared)!, result.trim() ? keccak256(stringToBytes(result.trim())) : `0x${"0".repeat(64)}`], { job: job.id, status: ["", "Succeeded", "Failed", "Cancelled"][status], declaredReward: parseAmount(job.token, declared), result })}
              data-testid="op-close"
            >
              Close job (refunds {amountText(job.token, job.balance)})
            </button>
          </>
        ) : null}
        <TxStatus state={tx.state} />
        {last ? <CallPreview to={CONTRACTS.purse} fn={last.fn} args={last.args} value={last.value} data={last.data} note="The last call you sent from this panel." /> : null}
      </div>
    </div>
  );
}

function RewardBox({ job, native }: { job: JobView; native: boolean }) {
  const tx = useTx();
  const [amount, setAmount] = useState("");
  const amt = parseAmount(job.token, amount);
  const data = amt !== null && amt > 0n ? encodeFunctionData({ abi: PURSE_ABI, functionName: "payReward", args: [BigInt(job.id), amt] }) : null;
  return (
    <div className="card" data-testid="reward-box">
      <p className="card-title">
        Pay the reward <span className="tag">anyone</span>
      </p>
      <p className="hint" style={{ marginTop: 0 }}>
        For whoever posted the task. The purse forwards it to the operator in the same transaction and records it as paid on-chain.
      </p>
      <label className="field">
        <span>Amount ({KNOWN_TOKENS[job.token.toLowerCase()]?.symbol ?? "units"})</span>
        <input className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} data-testid="rw-amount" />
      </label>
      <button type="button" className="btn btn-outline btn-sm" style={{ marginTop: 10 }} disabled={!data || !native || tx.busy} onClick={() => data && tx.send({ to: CONTRACTS.purse, data, value: amt! })} data-testid="rw-send">
        Pay reward
      </button>
      {!native ? <p className="hint">ERC-20 rewards need an approve first; use the SDK call.</p> : null}
      <TxStatus state={tx.state} doneText="Reward paid and forwarded." />
      <CallPreview to={CONTRACTS.purse} fn="payReward(job, amount)" args={{ job: job.id, amount: amt ?? "" }} value={native && amt ? amt : undefined} data={data} />
    </div>
  );
}
