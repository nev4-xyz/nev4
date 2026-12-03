"use client";

import { useState } from "react";
import { CONTRACTS, purseLive } from "@/config/contracts";
import { PURSE_ABI } from "@/lib/abi";
import { explain, read } from "@/lib/client";
import { amountText, KNOWN_TOKENS, parseAmountText, symbolOf } from "@/lib/purse";

/** Parses an estimate in a job's asset (decimals of a known token, raw units otherwise). */
function parseIn(token: string, text: string): bigint | null {
  const k = KNOWN_TOKENS[token.toLowerCase()];
  if (k) return parseAmountText(text, k.decimals);
  const t = text.trim();
  return /^\d{1,38}$/.test(t) ? BigInt(t) : null;
}

/**
 * canAccept(job, estimate) on the deployed purse, read through the site's relay (eth_call). The estimate is typed in the job's
 * own asset (HYPE, USDC…): on a job page the token is given, on /check it is read with getJob first.
 */
export function JobCheck({ jobId: fixed, token: fixedToken }: { jobId?: number; token?: string }) {
  const [job, setJob] = useState(fixed ? String(fixed) : "1");
  const [estimate, setEstimate] = useState("0.05");
  const [out, setOut] = useState<{ accept: boolean; headroom: bigint; balance: bigint; margin: bigint; token: string; estimate: bigint } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!purseLive()) return <p className="callout warn">NevfourJobPurse is not deployed yet, so there are no jobs to check. The check above runs the same code without a job.</p>;
  const run = async () => {
    const id = Number(job);
    if (!Number.isInteger(id) || id < 1) {
      setErr("Give a job id and an estimate.");
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const token = fixedToken ?? (await read<{ token: string }>({ to: CONTRACTS.purse, abi: PURSE_ABI, fn: "getJob", args: [BigInt(id)] })).token;
      const est = parseIn(token, estimate);
      if (est === null) {
        setErr(`Give the estimate as a plain ${symbolOf(token)} amount.`);
        setOut(null);
        return;
      }
      const r = await read<readonly [boolean, bigint, bigint, bigint]>({ to: CONTRACTS.purse, abi: PURSE_ABI, fn: "canAccept", args: [BigInt(id), est] });
      setOut({ accept: r[0], headroom: r[1], balance: r[2], margin: r[3], token, estimate: est });
    } catch (e) {
      setErr(explain(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div data-testid="job-check">
      <div className="grid2">
        {fixed ? null : (
          <label className="field">
            <span>Job id</span>
            <input className="input" inputMode="numeric" value={job} onChange={(e) => setJob(e.target.value)} data-testid="jc-job" />
          </label>
        )}
        <label className="field">
          <span>Cost estimate ({fixedToken ? symbolOf(fixedToken) : "in the job's asset"})</span>
          <input className="input" inputMode="decimal" value={estimate} onChange={(e) => setEstimate(e.target.value)} data-testid="jc-estimate" />
        </label>
      </div>
      <button type="button" className="btn btn-light btn-sm" style={{ marginTop: 12 }} onClick={run} disabled={busy} data-testid="jc-run">
        {busy ? "Reading…" : "Ask canAccept()"}
      </button>
      {err ? <p className="hint bad">{err}</p> : null}
      {out ? (
        <div style={{ marginTop: 12, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }} data-testid="jc-result">
          <span className={`tag ${out.accept ? "ok" : "no"}`}>{out.accept ? "Accept" : "Skip"}</span>
          <span className="num" style={{ fontSize: 14 }}>
            headroom {amountText(out.token, out.headroom, false)} · escrow {amountText(out.token, out.balance, false)} · reward − spent − estimate {amountText(out.token, out.margin)}
          </span>
          {out.accept && out.estimate > out.balance ? <span className="hint warn">Fits the cap, but the escrow holds less: fund the job first.</span> : null}
        </div>
      ) : null}
    </div>
  );
}
