"use client";

import { useState } from "react";
import { CONTRACTS, purseLive } from "@/config/contracts";
import { PURSE_ABI } from "@/lib/abi";
import { explain, read } from "@/lib/client";
import { hype, parseHype } from "@/lib/purse";

/** canAccept(job, estimate) on the deployed purse, read through the site's relay (eth_call). */
export function JobCheck({ jobId: fixed }: { jobId?: number }) {
  const [job, setJob] = useState(fixed ? String(fixed) : "1");
  const [estimate, setEstimate] = useState("0.05");
  const [out, setOut] = useState<{ accept: boolean; headroom: bigint; balance: bigint; margin: bigint } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!purseLive()) return <p className="callout warn">NevfourJobPurse is not deployed yet, so there are no jobs to check. The check above runs the same code without a job.</p>;
  const run = async () => {
    const id = Number(job);
    const est = parseHype(estimate);
    if (!Number.isInteger(id) || id < 1 || est === null) {
      setErr("Give a job id and a HYPE estimate.");
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const r = await read<readonly [boolean, bigint, bigint, bigint]>({ to: CONTRACTS.purse, abi: PURSE_ABI, fn: "canAccept", args: [BigInt(id), est] });
      setOut({ accept: r[0], headroom: r[1], balance: r[2], margin: r[3] });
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
          <span>Cost estimate (HYPE)</span>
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
            headroom {hype(out.headroom)} · escrow {hype(out.balance)} · reward − spent − estimate {hype(out.margin)} HYPE
          </span>
          {out.accept && parseHype(estimate)! > out.balance ? <span className="hint warn">Fits the cap, but the escrow holds less: fund the job first.</span> : null}
        </div>
      ) : null}
    </div>
  );
}
