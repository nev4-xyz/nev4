"use client";

import Link from "next/link";
import { useState } from "react";
import { CHAIN, explorerAddress } from "@/config/brand";
import { hype } from "@/lib/purse";
import { useQuote } from "@/components/check/useQuote";
import { StippleBudget } from "@/components/site/StippleBudget";

const toNum = (v: bigint | null) => (v === null ? 0 : Number(v) / 1e18);

/*
 * The accept/skip check before any work: reward, margin to keep, cost estimate. Prefilled with the arithmetic from the
 * product brief (reward 100, keep 30, estimate 80) scaled to small HYPE amounts; it is an example of the arithmetic, not a
 * job anyone ran. The verdict comes from the contract code on Elysium (see useQuote).
 */
export function AcceptCheck({ compact = false, initial = { reward: "0.1", margin: "0.03", estimate: "0.08" } }: { compact?: boolean; initial?: { reward: string; margin: string; estimate: string } }) {
  const [reward, setReward] = useState(initial.reward);
  const [margin, setMargin] = useState(initial.margin);
  const [estimate, setEstimate] = useState(initial.estimate);
  const q = useQuote(reward, margin, estimate);
  const cap = q.local?.cap ?? null;

  const verdict = q.local ? (q.local.accept ? "Accept" : "Skip") : "—";
  return (
    <div data-testid="accept-check">
      <div className="grid2" style={{ gridTemplateColumns: compact ? "repeat(3, minmax(0, 1fr))" : undefined }}>
        <label className="field">
          <span>Reward (HYPE)</span>
          <input className="input" inputMode="decimal" value={reward} onChange={(e) => setReward(e.target.value)} data-testid="q-reward" aria-invalid={q.reward === null} />
        </label>
        <label className="field">
          <span>Margin to keep</span>
          <input className="input" inputMode="decimal" value={margin} onChange={(e) => setMargin(e.target.value)} data-testid="q-margin" aria-invalid={q.margin === null} />
        </label>
        <label className="field" style={compact ? undefined : { gridColumn: "1 / -1" }}>
          <span>Cost estimate (data + compute)</span>
          <input className="input" inputMode="decimal" value={estimate} onChange={(e) => setEstimate(e.target.value)} data-testid="q-estimate" aria-invalid={q.estimate === null} />
        </label>
      </div>

      {compact ? null : (
        <div style={{ position: "relative", height: 120, marginTop: 16, border: "1px solid var(--hair)" }}>
          <StippleBudget reward={toNum(q.reward)} cap={toNum(cap)} used={toNum(q.estimate)} />
        </div>
      )}

      {q.inputError ? (
        <p className="hint bad" style={{ marginTop: 12 }}>
          {q.inputError}
        </p>
      ) : (
        <div style={{ marginTop: 14 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
            <span className={`tag ${q.local?.accept ? "ok" : "no"}`} data-testid="q-verdict">
              {verdict}
            </span>
            <span className="num" style={{ fontSize: 14 }}>
              cap {hype(cap ?? 0n)} · estimate {hype(q.estimate ?? 0n)} · left after costs {hype(q.local?.marginIfEstimate ?? 0n)} HYPE
            </span>
          </div>
          <p className="hint" style={{ marginTop: 8 }} data-testid="q-source">
            {q.loading ? (
              <>
                <span className="spin-braille" /> Asking the contract on {CHAIN.name}…
              </>
            ) : q.onChain?.value ? (
              <>
                {q.agrees ? "The contract agrees: " : "The contract answered differently: "}quote() ran on {q.onChain.value.ranOn === "deployed purse" ? (
                  <a href={explorerAddress(q.onChain.value.address)} target="_blank" rel="noreferrer">
                    the deployed purse
                  </a>
                ) : (
                  "this build's bytecode via an eth_call state override (the purse is not deployed yet)"
                )}{" "}
                at block {q.onChain.value.block?.toLocaleString("en-US") ?? "latest"}.
              </>
            ) : q.onChain?.error ? (
              <>Shown from the browser&apos;s copy of the arithmetic; the chain did not answer ({q.onChain.error}).</>
            ) : null}
          </p>
          {compact ? null : (
            <p className="hint" style={{ marginTop: 6 }}>
              Prefilled with the rule&apos;s worked example (reward 100, keep 30, estimate 80) at 1/1000 scale in HYPE. Change any number.{" "}
              <Link href="/jobs/new">Open a real job with these limits →</Link>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
