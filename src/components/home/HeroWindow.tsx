"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CHAIN } from "@/config/brand";
import { CONTRACT_NAME, purseLive } from "@/config/contracts";
import { amountText, hype, parseHype, type JobView } from "@/lib/purse";
import { useQuote } from "@/components/check/useQuote";
import { StippleBudget } from "@/components/site/StippleBudget";

const LINE = "Reward 0.1, keep 0.03, estimate 0.08. Accept?";

/*
 * The hero's app window. Sidebar: the newest real jobs from NevfourJobPurse (or the plain fact that it is not deployed yet,
 * never invented rows). Main: the budget stipple and a prompt card with the accept/skip check, answered by the contract's
 * quote() on Elysium.
 */
export function HeroWindow() {
  const [reward, setReward] = useState("0.1");
  const [margin, setMargin] = useState("0.03");
  const [estimate, setEstimate] = useState("0.08");
  const q = useQuote(reward, margin, estimate);
  const [typed, setTyped] = useState(LINE);
  const [jobs, setJobs] = useState<{ deployed: boolean; total: number; jobs: JobView[] } | null>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let i = 0;
    const id = window.setInterval(() => {
      i += 1;
      setTyped(LINE.slice(0, i));
      if (i >= LINE.length) window.clearInterval(id);
    }, 38);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    fetch("/api/jobs", { cache: "no-store" })
      .then((r) => r.json())
      .then((v) => setJobs(v))
      .catch(() => setJobs(null));
  }, []);

  const n = (v: bigint | null) => (v === null ? 0 : Number(v) / 1e18);
  return (
    <div className="win" data-testid="hero-window">
      <div className="win-bar">
        <span className="dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span className="tab on">Accept check</span>
        <Link className="tab" href="/jobs/new" style={{ textDecoration: "none" }}>
          Open a job
        </Link>
        <Link className="tab" href="/jobs" style={{ textDecoration: "none" }}>
          Ledger
        </Link>
      </div>
      <div className="win-body">
        <aside className="win-side" aria-label="Jobs on chain">
          <h4>{CONTRACT_NAME}</h4>
          {!purseLive() ? (
            <div className="row">
              <span className="st" />
              <span>Not deployed yet</span>
            </div>
          ) : jobs === null ? (
            <div className="row">
              <span className="spin-braille" /> reading {CHAIN.name}
            </div>
          ) : jobs.jobs.length === 0 ? (
            <div className="row">
              <span className="st" />
              <span>No jobs opened yet</span>
            </div>
          ) : (
            jobs.jobs.slice(0, 7).map((j, i) => (
              <Link key={j.id} href={`/jobs/${j.id}`} className={`row ${i === 0 ? "on" : ""}`} style={{ textDecoration: "none" }}>
                <span className={`st ${j.status === "Open" ? "open" : j.status === "Failed" ? "failed" : ""}`} />
                <span className={i === 0 ? "shimmer" : ""}>
                  Job {j.id} · {amountText(j.token, j.spent, false, 4)}/{amountText(j.token, j.cap, true, 4)}
                </span>
              </Link>
            ))
          )}
          <h4>Try</h4>
          <Link href="/check" className="row" style={{ textDecoration: "none" }}>
            <span className="st open" />
            <span>Accept check</span>
          </Link>
          <Link href="/jobs/new" className="row" style={{ textDecoration: "none" }}>
            <span className="st open" />
            <span>Open a job</span>
          </Link>
          <Link href="/sdk" className="row" style={{ textDecoration: "none" }}>
            <span className="st" />
            <span>Agent SDK</span>
          </Link>
        </aside>
        <div className="win-main" style={{ minHeight: 420 }}>
          <StippleBudget reward={n(q.reward)} cap={n(q.local?.cap ?? null)} used={n(q.estimate)} />
          <div className="prompt">
            <p className="mono" style={{ margin: 0, fontSize: 13 }}>
              {typed}
              <span className="caret" aria-hidden="true" />
            </p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, marginTop: 12 }}>
              <label className="field">
                <span>Reward</span>
                <input className="input" style={{ height: 36 }} inputMode="decimal" value={reward} onChange={(e) => setReward(e.target.value)} aria-label="Reward in HYPE" data-testid="hero-reward" />
              </label>
              <label className="field">
                <span>Keep</span>
                <input className="input" style={{ height: 36 }} inputMode="decimal" value={margin} onChange={(e) => setMargin(e.target.value)} aria-label="Margin to keep in HYPE" data-testid="hero-margin" />
              </label>
              <label className="field">
                <span>Estimate</span>
                <input className="input" style={{ height: 36 }} inputMode="decimal" value={estimate} onChange={(e) => setEstimate(e.target.value)} aria-label="Cost estimate in HYPE" data-testid="hero-estimate" />
              </label>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 12, fontSize: 12.5 }}>
              <span className={`tag ${q.local?.accept ? "ok" : "no"}`} data-testid="hero-verdict">
                {q.inputError ? "—" : q.local?.accept ? "Accept" : "Skip"}
              </span>
              <span className="num muted">{q.inputError ?? `cap ${hype(q.local!.cap)} · left ${hype(q.local!.marginIfEstimate)} HYPE`}</span>
            </div>
            <p className="hint" style={{ marginTop: 8 }} data-testid="hero-source">
              {q.loading ? (
                <>
                  <span className="spin-braille" /> quote() on {CHAIN.name}…
                </>
              ) : q.onChain?.value ? (
                `${q.agrees ? "Contract agrees" : "Contract differs"}: quote() on ${q.onChain.value.ranOn === "deployed purse" ? "the deployed purse" : "this build's bytecode (state override)"}, block ${q.onChain.value.block?.toLocaleString("en-US") ?? "latest"}.`
              ) : q.onChain?.error ? (
                "Chain unreachable; browser arithmetic shown."
              ) : null}
            </p>
          </div>
          <p className="hint" style={{ position: "relative", zIndex: 1, width: "min(560px, calc(100% - 32px))", margin: "10px auto 18px" }}>
            Example of the arithmetic (reward 100, keep 30, estimate 80) at 1/1000 scale. {parseHype(estimate) !== null ? "Mint dots: the estimate inside the cap. Amber: the part a job would hold." : ""}
          </p>
        </div>
      </div>
    </div>
  );
}
