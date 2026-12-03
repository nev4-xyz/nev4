import Link from "next/link";
import { BRAND, CHAIN } from "@/config/brand";
import { CONTRACT_NAME } from "@/config/contracts";
import { HeroWindow } from "@/components/home/HeroWindow";
import { LivePill } from "@/components/home/LivePill";
import { Reveal } from "@/components/site/Reveal";
import { ArrowDown, ArrowUpRight, BookIcon, CodeIcon, ShieldIcon } from "@/components/site/Icons";
import { JsonLd } from "@/components/JsonLd";
import { HOME_DESCRIPTION, HOME_TITLE, appLd, faqLd, pageMeta } from "@/lib/seo";

export const metadata = pageMeta({ path: "/", title: HOME_TITLE, description: HOME_DESCRIPTION });

const FAQ = [
  {
    q: "What does a job's cap protect?",
    a: "The margin you set. The cap is reward minus the margin to keep, and NevfourJobPurse refuses to pay anything past it: a spend that would cross the cap is recorded as held and nothing moves. You can lower a cap later, never raise it.",
  },
  {
    q: "Who holds the money while a job runs?",
    a: `The purse contract on ${CHAIN.name}, per job. Only the job's agent key can pay out of it, and only to providers you allow-listed. Only you, the operator, can take unspent funds back, at any time. There is no owner, admin key, fee or upgrade path.`,
  },
  {
    q: "What if the agent's key leaks?",
    a: "The key can only pay allow-listed providers, only up to the cap and the per-spend limit you set, only before the job's deadline. Revoke it with one transaction (setAgent to zero) and withdraw the rest; both take effect in the same block.",
  },
  {
    q: "Where does the reward come from?",
    a: "Whoever posted the task. If they pay through payReward, the HYPE is forwarded straight to you in the same transaction and the report shows it as paid on-chain with the payer's address. A reward paid elsewhere can be declared when you close the job; the report labels it as declared by the operator.",
  },
  {
    q: "Does a failed job hide its costs?",
    a: "No. Closing a job as failed keeps every spend on record and the net result goes negative by what was spent. The unspent remainder returns to you on close.",
  },
  {
    q: `Do I need the ${BRAND.symbol} token?`,
    a: `No. Opening, funding, spending and closing need only HYPE for gas and the budget itself, in HYPE or USDC. Paying for job credits in ${BRAND.symbol} is a Concept until the token exists.`,
  },
  {
    q: "Is an estimate a promise of what a job will cost?",
    a: "No. The accept check compares your estimate with the cap before work starts; the actual costs are whatever the agent pays, and the cap is what stops them. Nothing here predicts prices, returns or earnings.",
  },
];

function Globe() {
  const mer = Array.from({ length: 15 }, (_, i) => i - 7);
  return (
    <svg className="globe" viewBox="0 0 1400 600" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
      <g fill="none" stroke="rgb(151 252 227 / 0.12)" strokeWidth="1">
        {[0, 1, 2, 3, 4].map((k) => (
          <ellipse key={k} cx="700" cy={820} rx={760 + k * 40} ry={380 + k * 90} />
        ))}
        <g className="mer">
          {mer.map((m) => (
            <path key={m} d={`M ${700 + m * 120} 0 Q ${700 + m * 60} 300 ${700 + m * 18} 640`} />
          ))}
        </g>
      </g>
    </svg>
  );
}

export default function Home() {
  return (
    <>
      <JsonLd data={[appLd, faqLd(FAQ)]} />
      <section style={{ paddingTop: "clamp(56px, 9vw, 136px)", textAlign: "center" }}>
        <div className="wrap">
          <LivePill />
          <h1 className="display" style={{ marginTop: 28 }}>
            <span className="line">
              <span>Job budgets for AI agents</span>
            </span>
            <span className="line">
              <span style={{ "--d": "90ms" } as React.CSSProperties}>on {CHAIN.name}.</span>
            </span>
          </h1>
          <p className="lead" style={{ maxWidth: 760, margin: "22px auto 0" }}>
            {BRAND.tagline} The cap is reward minus the margin you keep, enforced by a contract while the agent buys data and compute.
          </p>
          <div style={{ display: "flex", justifyContent: "center", gap: 10, marginTop: 32, flexWrap: "wrap" }}>
            <Link href="/jobs/new" className="btn btn-light" data-testid="cta-open">
              Open a job
            </Link>
            <Link href="/docs" className="btn btn-outline btn-sq" aria-label="Docs">
              <BookIcon size={18} />
            </Link>
            <Link href="/sdk" className="btn btn-outline btn-sq" aria-label="Agent SDK">
              <CodeIcon size={18} />
            </Link>
          </div>
        </div>
        <div className="wrap" style={{ marginTop: "clamp(48px, 7vw, 88px)", textAlign: "left" }}>
          <HeroWindow />
        </div>
        <div style={{ display: "grid", placeItems: "center", marginTop: 40, color: "var(--dim)" }} aria-hidden="true">
          <ArrowDown size={18} />
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <Reveal className="text-center" as="div">
            <h2 className="h2">One purse per job, three moves</h2>
            <p className="lead" style={{ marginTop: 14 }}>Open with a cap. Let the agent spend inside it. Close with the outcome.</p>
          </Reveal>
          <div className="cols3" style={{ marginTop: 56 }}>
            {[
              ["01", "Open", "Reward 0.1 HYPE, keep 0.03 → cap 0.07. Escrow up to the cap, name the agent key, allow-list providers, pick a deadline."],
              ["02", "Spend", "The agent key calls spend(job, provider, amount, kind, memo). Inside the cap it pays the provider directly; past it, the spend is held on-chain."],
              ["03", "Close", "Record succeeded, failed or cancelled. The unspent rest returns to you; the report shows reward, every cost and the net."],
            ].map(([n, t, d], i) => (
              <Reveal key={n} delay={i * 80} className="rule-top">
                <p className="eyebrow">{n}</p>
                <h3 className="h3" style={{ marginTop: 10 }}>
                  {t}
                </h3>
                <p className="body" style={{ marginTop: 10 }}>
                  {d}
                </p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="sec" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <div className="feat">
            <Reveal>
              <h3 className="h3">The cap comes from your margin, not a guess</h3>
              <p className="body" style={{ marginTop: 14, maxWidth: 520 }}>
                You say what the job pays and what you must keep. NEV4 turns that into the most the agent may spend, and the contract holds it there for the life of the job. Lowering it later is allowed; raising it is not.
              </p>
            </Reveal>
            <Reveal delay={80}>
              <div className="card term">
                <div>
                  <span className="p">❯</span> openJob(reward 0.1, minMargin 0.03)
                </div>
                <div className="good">✓ cap = reward − minMargin = 0.07 HYPE</div>
                <div>
                  <span className="p">❯</span> lowerCap(job, 0.05)
                </div>
                <div className="good">✓ cap 0.07 → 0.05</div>
                <div>
                  <span className="p">❯</span> lowerCap(job, 0.08)
                </div>
                <div className="bad">✗ CapCanOnlyGoDown</div>
              </div>
            </Reveal>
          </div>

          <div className="feat flip">
            <Reveal>
              <h3 className="h3">Accept or skip before the first purchase</h3>
              <p className="body" style={{ marginTop: 14, maxWidth: 520 }}>
                canAccept(job, estimate) is a free read anyone can call. An estimate of 0.08 against a 0.07 cap says skip; 0.05 says go, with 0.05 left after costs. The agent can ask before it starts, from the browser or its own process.
              </p>
              <Link href="/check" className="btn btn-outline btn-sm" style={{ marginTop: 20 }}>
                Run the check <ArrowUpRight size={12} />
              </Link>
            </Reveal>
            <Reveal delay={80}>
              <div className="card">
                <p className="card-title">
                  canAccept <span className="tag">view</span>
                </p>
                <div className="rows">
                  {[
                    ["estimate 0.08", "Skip", "no", 1],
                    ["estimate 0.05", "Accept", "ok", 0.71],
                    ["estimate 0.07", "Accept", "ok", 1],
                  ].map(([e, v, c, w]) => (
                    <div key={e as string} data-reveal="" className="in-row">
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span className="num">{e}</span>
                        <span className={`tag ${c}`}>{v}</span>
                      </div>
                      <span className="bar" style={{ "--w": w, background: c === "no" ? "var(--bad)" : undefined } as React.CSSProperties} />
                    </div>
                  ))}
                </div>
              </div>
            </Reveal>
          </div>

          <div className="feat">
            <Reveal>
              <h3 className="h3">Past the cap, a spend is held, on the record</h3>
              <p className="body" style={{ marginTop: 14, maxWidth: 520 }}>
                A purchase that would cross the cap, the per-spend limit or the escrow balance, or that names a provider you did not allow, does not move funds. The contract writes SpendHeld with the reasons, so the attempt is visible next to the paid lines.
              </p>
            </Reveal>
            <Reveal delay={80}>
              <div className="card">
                <p className="card-title">
                  Spend ledger <span className="tag">events</span>
                </p>
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>Kind</th>
                      <th>Provider</th>
                      <th className="r">HYPE</th>
                      <th>Result</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Data</td>
                      <td>Provider A</td>
                      <td className="r num">0.02</td>
                      <td>
                        <span className="tag ok">Paid</span>
                      </td>
                    </tr>
                    <tr>
                      <td>Compute</td>
                      <td>Provider B</td>
                      <td className="r num">0.04</td>
                      <td>
                        <span className="tag ok">Paid</span>
                      </td>
                    </tr>
                    <tr className="held">
                      <td>Compute</td>
                      <td>Provider B</td>
                      <td className="r num">0.02</td>
                      <td>
                        <span className="tag hold">Held: over cap</span>
                      </td>
                    </tr>
                  </tbody>
                </table>
                <p className="hint" style={{ marginTop: 10 }}>Worked example of the layout. A real job&apos;s rows come from its events on {CHAIN.name}, with addresses and tx links.</p>
              </div>
            </Reveal>
          </div>

          <div className="feat flip">
            <Reveal>
              <h3 className="h3">Close with what it really earned</h3>
              <p className="body" style={{ marginTop: 14, maxWidth: 520 }}>
                The report puts the reward received next to the cost breakdown (data, compute, other, per provider) and the net. A reward paid through the purse is forwarded to you and counted as paid on-chain; one paid elsewhere is shown as declared.
              </p>
            </Reveal>
            <Reveal delay={80}>
              <div className="card">
                <p className="card-title">Closed job report</p>
                <dl className="kv">
                  <dt>Reward paid on-chain</dt>
                  <dd>0.1</dd>
                  <dt>Data</dt>
                  <dd>−0.02</dd>
                  <dt>Compute</dt>
                  <dd>−0.04</dd>
                  <dt>Net</dt>
                  <dd className="good">0.04 HYPE</dd>
                </dl>
                <p className="hint" style={{ marginTop: 10 }}>Worked example of the arithmetic, not a recorded job.</p>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      <section className="sec" style={{ borderTop: "1px solid var(--hair)" }}>
        <div className="wrap">
          <Reveal>
            <h2 className="h2">Who can do what</h2>
            <p className="lead" style={{ marginTop: 14, maxWidth: 720 }}>
              Every power in {CONTRACT_NAME}, in full. Nobody else can move a job&apos;s funds.
            </p>
          </Reveal>
          <div className="cols3" style={{ marginTop: 48 }}>
            {[
              ["Operator", "The wallet that opened the job.", ["Fund up to the cap", "Withdraw unspent funds, any time", "Set or revoke the agent key", "Edit the provider allow-list", "Lower the cap (never raise it)", "Close with the outcome"]],
              ["Agent key", "A session key you name per job.", ["Pay allow-listed providers from the escrow", "Only inside cap, per-spend limit and balance", "Only before the deadline, only while open", "Cannot withdraw, change limits or pay anyone else"]],
              ["Anyone", "Every other address.", ["Pay the job's reward (forwarded to the operator)", "Read the cap, balance, ledger and net", "Run canAccept and checkSpend", "Nothing else"]],
            ].map(([t, sub, items], i) => (
              <Reveal key={t as string} delay={i * 80} className="panel">
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 500 }}>{t}</h3>
                <p className="muted" style={{ margin: "6px 0 14px", fontSize: 14 }}>
                  {sub}
                </p>
                <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6, fontSize: 14.5, color: "var(--muted)" }}>
                  {(items as string[]).map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="sec" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <Reveal>
            <h2 className="h2">
              Open code.
              <br />
              No admin key.
            </h2>
            <p className="lead" style={{ marginTop: 14 }}>
              <Link href="/api/proof" style={{ textDecoration: "none" }}>
                Check the deployment yourself ↗
              </Link>
            </p>
          </Reveal>
          <div className="cols3" style={{ marginTop: 40 }}>
            {[
              [<CodeIcon key="i" size={18} />, "MIT licensed", "The contract, the site and the agent SDK ship together. verify-deployment compares the bytecode on chain with this build byte for byte."],
              [<ShieldIcon key="i" size={18} />, "No owner, no fee", "No admin function, no upgrade path, no protocol fee. Fee-on-transfer tokens are refused; reentrancy is blocked; the forge suite includes hostile providers and tokens."],
              [<BookIcon key="i" size={18} />, "Escrow equals what is unspent", "The purse holds exactly the sum of every job's unspent balance. Invariant tests check it across random opens, spends, withdrawals and closes."],
            ].map(([ic, t, d], i) => (
              <Reveal key={t as string} delay={i * 80} className="rule-top">
                <span className="muted">{ic}</span>
                <h3 style={{ margin: "12px 0 8px", fontSize: 18, fontWeight: 500 }}>{t}</h3>
                <p className="body" style={{ margin: 0, fontSize: 15.5 }}>
                  {d}
                </p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="sec" style={{ borderTop: "1px solid var(--hair)" }}>
        <div className="wrap faq">
          <div className="title">
            <h2 className="h2">
              Frequently
              <br />
              asked questions
            </h2>
          </div>
          <div>
            {FAQ.map((f) => (
              <details key={f.q}>
                <summary>
                  {f.q}
                  <span className="plus" aria-hidden="true">
                    +
                  </span>
                </summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="cta">
        <Globe />
        <div className="wrap" style={{ position: "relative" }}>
          <h2 className="display">
            <span className="line">
              <span>Set the cap before the agent spends.</span>
            </span>
          </h2>
          <div style={{ display: "flex", justifyContent: "center", gap: 10, marginTop: 32, flexWrap: "wrap" }}>
            <Link href="/jobs/new" className="btn btn-light">
              Open a job
            </Link>
            <Link href="/jobs" className="btn btn-outline">
              See jobs on chain
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
