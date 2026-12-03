"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CHAIN, explorerAddress, explorerTx, shortAddress } from "@/config/brand";
import { CONTRACTS, CONTRACT_NAME, purseLive } from "@/config/contracts";
import { storageKey } from "@/config/storage";
import { useJson } from "@/lib/useJson";
import { amountText, KIND, KNOWN_TOKENS, memoText, reasonWords, specHashOf, type JobView, type LedgerEntry } from "@/lib/purse";
import { dateText } from "@/lib/format";
import { JobCheck } from "@/components/check/JobCheck";
import { JobActions } from "@/components/jobs/JobActions";

type Answer = { deployed: boolean; found?: boolean; job?: JobView; ledger?: LedgerEntry[]; readAt?: number };

const EVENT_LABEL: Record<string, string> = {
  JobOpened: "Opened",
  JobFunded: "Funded",
  AgentSet: "Agent key set",
  ProviderSet: "Provider list",
  CapLowered: "Cap lowered",
  Spent: "Paid",
  SpendHeld: "Held",
  Withdrawn: "Withdrawn",
  RewardPaid: "Reward paid",
  JobClosedOut: "Closed",
};

export function JobReport({ id }: { id: number }) {
  const { data, error } = useJson<Answer>(purseLive() ? `/api/job/${id}` : null, 10_000);
  const [specText, setSpecText] = useState("");
  const [savedSpec, setSavedSpec] = useState<string | null>(null);
  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        setSavedSpec(localStorage.getItem(storageKey("spec", String(id))));
      } catch {
        setSavedSpec(null);
      }
    }, 0);
    return () => window.clearTimeout(t);
  }, [id]);

  const job = data?.job;
  const ledger = useMemo(() => data?.ledger ?? [], [data]);
  const derived = useMemo(() => {
    const providers = new Map<string, boolean>();
    const byProvider = new Map<string, bigint>();
    const payers: { payer: string; amount: string; tx: string }[] = [];
    for (const e of ledger) {
      if (e.event === "ProviderSet") providers.set(String(e.args.provider).toLowerCase(), Boolean(e.args.allowed));
      if (e.event === "Spent") {
        const p = String(e.args.provider).toLowerCase();
        byProvider.set(p, (byProvider.get(p) ?? 0n) + BigInt(String(e.args.amount)));
      }
      if (e.event === "RewardPaid") payers.push({ payer: String(e.args.payer), amount: String(e.args.amount), tx: e.tx });
    }
    return { allowed: [...providers.entries()].filter(([, a]) => a).map(([p]) => p), byProvider: [...byProvider.entries()].sort((a, b) => (b[1] > a[1] ? 1 : -1)), payers };
  }, [ledger]);

  if (!purseLive())
    return (
      <p className="callout warn">
        {CONTRACT_NAME} is not deployed on {CHAIN.name} yet, so job #{id} does not exist. <Link href="/jobs/new">Prepare a job</Link> and see its exact call, or run the <Link href="/check">accept check</Link>.
      </p>
    );
  if (error && !data) return <p className="callout bad">The chain could not be read right now. Try again in a minute.</p>;
  if (!data) return <p className="hint"><span className="spin-braille" /> Reading job #{id} from {CHAIN.name}…</p>;
  if (!job)
    return (
      <p className="callout">
        No job #{id} in {CONTRACT_NAME}. <Link href="/jobs">See all jobs</Link>.
      </p>
    );

  const a = (v: string | bigint) => amountText(job.token, v);
  const cap = BigInt(job.cap);
  const spent = BigInt(job.spent);
  const bal = BigInt(job.balance);
  const head = cap > spent ? cap - spent : 0n;
  const pct = (x: bigint) => (cap > 0n ? Number((x * 10000n) / cap) / 100 : 0);
  const reward = BigInt(job.reward);
  const closed = job.status !== "Open";
  const specOk = specText.trim() ? specHashOf(specText) === job.specHash : null;
  const savedOk = savedSpec ? specHashOf(savedSpec) === job.specHash : null;

  return (
    <div className="stack" data-testid="job-report">
      <section className="panel">
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <span className={`tag ${job.status === "Open" ? "ok" : job.status === "Failed" ? "no" : ""}`} data-testid="job-status">
              {job.status}
            </span>
            <span className="muted" style={{ fontSize: 14 }}>
              opened {dateText(job.openedAt)} · deadline {dateText(job.deadline)}
              {closed ? ` · closed ${dateText(job.closedAt)}` : ""}
            </span>
          </div>
          <a className="btn btn-outline btn-sm" href={`${explorerAddress(CONTRACTS.purse)}?tab=logs`} target="_blank" rel="noreferrer">
            Contract events ↗
          </a>
        </div>
        <div className="meter" style={{ marginTop: 20 }} aria-label={`Spent ${pct(spent)}% of the cap`}>
          <span className="spent" style={{ width: `${Math.min(100, pct(spent))}%` }} />
          <span className="bal" style={{ left: `${Math.min(100, pct(spent))}%`, width: `${Math.min(100 - Math.min(100, pct(spent)), pct(bal))}%` }} />
        </div>
        <div className="legend">
          <span>
            <i style={{ background: "var(--mint)" }} />
            spent {a(spent)}
          </span>
          <span>
            <i style={{ background: "repeating-linear-gradient(135deg, rgb(151 252 227 / .5) 0 3px, transparent 3px 6px)" }} />
            escrow {a(bal)}
          </span>
          <span>headroom {a(head)}</span>
          <span>cap {a(cap)}</span>
        </div>
        <div className="cols3" style={{ marginTop: 20, gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 16 }}>
          {[
            ["Reward set", a(reward)],
            ["Margin to keep", a(job.minMargin)],
            ["Spends paid", String(job.spendCount)],
            ["Spends held", String(job.heldCount)],
            ["Withdrawn", a(job.withdrawn)],
            ["Per-spend limit", BigInt(job.maxPerSpend) === 0n ? "none" : a(job.maxPerSpend)],
          ].map(([k, v]) => (
            <div key={k} className="stat">
              <div className="k">{k}</div>
              <div className="v" style={{ fontSize: "1.25rem" }}>
                {v}
              </div>
            </div>
          ))}
        </div>
        <dl className="kv" style={{ marginTop: 20 }}>
          <dt>Operator</dt>
          <dd>
            <a href={explorerAddress(job.operator)} target="_blank" rel="noreferrer">
              {job.operator}
            </a>
          </dd>
          <dt>Agent key</dt>
          <dd>{/^0x0{40}$/.test(job.agent) ? "none (revoked or not set)" : job.agent}</dd>
          <dt>Allowed providers</dt>
          <dd>{derived.allowed.length ? derived.allowed.map((p) => shortAddress(p)).join(", ") : "none"}</dd>
          <dt>Asset</dt>
          <dd data-testid="job-asset">{/^0x0{40}$/.test(job.token) ? "HYPE (native)" : KNOWN_TOKENS[job.token.toLowerCase()] ? `${KNOWN_TOKENS[job.token.toLowerCase()].symbol} (${job.token})` : job.token}</dd>
        </dl>
      </section>

      <section className="panel" data-testid="job-outcome">
        <h2 className="h3">{closed ? "Closed job report" : "Result so far"}</h2>
        <div className="grid2" style={{ marginTop: 16 }}>
          <dl className="kv">
            <dt>Reward paid on-chain</dt>
            <dd>{a(job.rewardPaid)}</dd>
            <dt>Reward declared by operator</dt>
            <dd>{closed ? a(job.rewardDeclared) : "at close"}</dd>
            {KIND.map((k, i) => (
              <div key={k} style={{ display: "contents" }}>
                <dt>{k}</dt>
                <dd>−{a(job.spentByKind[i])}</dd>
              </div>
            ))}
            <dt>Net</dt>
            <dd className={BigInt(job.net) < 0n ? "bad" : "good"} data-testid="job-net">
              {a(job.net)}
            </dd>
          </dl>
          <div>
            <p className="hint" style={{ marginTop: 0 }}>Cost by provider</p>
            <div className="rows">
              {derived.byProvider.length === 0 ? <p className="hint">No paid spends yet.</p> : null}
              {derived.byProvider.map(([p, v]) => (
                <div key={p} data-reveal="">
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <a className="mono" href={explorerAddress(p)} target="_blank" rel="noreferrer">
                      {shortAddress(p)}
                    </a>
                    <span className="num">{a(v)}</span>
                  </div>
                  <span className="bar" style={{ "--w": spent > 0n ? Number((v * 1000n) / spent) / 1000 : 0 } as React.CSSProperties} />
                </div>
              ))}
            </div>
            {derived.payers.length ? (
              <p className="hint" style={{ marginTop: 12 }}>
                Reward payers:{" "}
                {derived.payers.map((p, i) => (
                  <span key={p.tx}>
                    {i ? ", " : ""}
                    <a href={explorerTx(p.tx)} target="_blank" rel="noreferrer">
                      {shortAddress(p.payer)}
                    </a>{" "}
                    {a(p.amount)}
                    {p.payer.toLowerCase() === job.operator.toLowerCase() ? " (the operator itself)" : ""}
                  </span>
                ))}
              </p>
            ) : null}
          </div>
        </div>
        <p className="hint" style={{ marginTop: 14 }}>
          Net = reward paid on-chain + reward declared − spent. Failed jobs keep their costs here. {closed && !/^0x0{64}$/.test(job.resultHash) ? `Result hash ${job.resultHash.slice(0, 18)}…` : ""}
        </p>
      </section>

      <section className="panel">
        <h2 className="h3">Ledger</h2>
        <p className="hint" style={{ marginTop: 6 }}>Every event of job #{id}, oldest first, from {CHAIN.name} logs.</p>
        <div style={{ overflowX: "auto", marginTop: 12 }}>
          <table className="tbl" data-testid="ledger">
            <thead>
              <tr>
                <th>When</th>
                <th>Event</th>
                <th>Detail</th>
                <th className="r">Amount</th>
                <th>Tx</th>
              </tr>
            </thead>
            <tbody>
              {ledger.map((e) => (
                <tr key={`${e.tx}-${e.logIndex}`} className={e.event === "SpendHeld" ? "held" : ""}>
                  <td className="num" style={{ whiteSpace: "nowrap" }}>{e.time ? dateText(e.time) : `block ${e.block}`}</td>
                  <td>{EVENT_LABEL[e.event] ?? e.event}</td>
                  <td>{detail(e, a)}</td>
                  <td className="r num">{amountOf(e, a)}</td>
                  <td>
                    <a href={explorerTx(e.tx)} target="_blank" rel="noreferrer" className="mono">
                      {e.tx.slice(0, 8)}…
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel">
        <h2 className="h3">Check an estimate against this job</h2>
        <div style={{ marginTop: 12 }}>
          <JobCheck jobId={id} token={job.token} />
        </div>
      </section>

      <JobActions job={job} allowed={derived.allowed} />

      <section className="panel">
        <h2 className="h3">Job description</h2>
        <p className="hint" style={{ marginTop: 6 }}>Only the hash is on chain ({job.specHash.slice(0, 18)}…). Paste the text to check it.</p>
        {savedSpec ? (
          <p className={savedOk ? "hint good" : "hint bad"}>
            Saved in this browser: “{savedSpec.slice(0, 160)}” {savedOk ? "matches the hash." : "does not match the hash."}
          </p>
        ) : null}
        <textarea className="input" rows={2} value={specText} onChange={(e) => setSpecText(e.target.value)} placeholder="Paste the job description" />
        {specOk !== null ? <p className={specOk ? "hint good" : "hint bad"}>{specOk ? "Matches the on-chain hash." : "Does not match."}</p> : null}
      </section>
    </div>
  );
}

function detail(e: LedgerEntry, a: (v: string) => string): string {
  const g = (k: string) => String(e.args[k] ?? "");
  switch (e.event) {
    case "JobOpened":
      return `cap ${a(g("cap"))} · deadline ${dateText(Number(g("deadline")))}`;
    case "AgentSet":
      return /^0x0{40}$/.test(g("agent")) ? "revoked" : shortAddress(g("agent"));
    case "ProviderSet":
      return `${shortAddress(g("provider"))} ${e.args.allowed ? "allowed" : "removed"}`;
    case "CapLowered":
      return `${a(g("oldCap"))} → ${a(g("newCap"))}`;
    case "Spent":
      return `${KIND[Number(g("kind"))] ?? "?"} → ${shortAddress(g("provider"))}${memoText(g("memo")) ? ` · ${memoText(g("memo"))}` : ""}`;
    case "SpendHeld":
      return `${KIND[Number(g("kind"))] ?? "?"} → ${shortAddress(g("provider"))}: ${reasonWords(Number(g("reasons"))).join("; ")}`;
    case "RewardPaid":
      return `from ${shortAddress(g("payer"))}`;
    case "JobClosedOut":
      return `${["Open", "Succeeded", "Failed", "Cancelled"][Number(g("status"))] ?? "?"} · refunded ${a(g("refunded"))}`;
    default:
      return "";
  }
}

function amountOf(e: LedgerEntry, a: (v: string) => string): string {
  const v = e.args.amount;
  if (v === undefined) return "";
  return e.event === "Spent" || e.event === "Withdrawn" ? `−${a(String(v))}` : a(String(v));
}
