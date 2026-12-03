import Link from "next/link";
import { CHAIN, explorerAddress } from "@/config/brand";
import { CONTRACTS, CONTRACT_NAME, purseLive } from "@/config/contracts";
import { PageHead } from "@/components/site/PageHead";
import { REASONS } from "@/lib/purse";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/docs",
  title: "Docs | NEV4",
  description: `How NevfourJobPurse works on ${CHAIN.name}: the cap rule, roles and powers, held spends, reason bits, events, closing a job and the limits of what it covers.`,
});

const EVENTS: [string, string][] = [
  ["JobOpened(jobId, operator, agent, token, reward, minMargin, cap, maxPerSpend, deadline, specHash)", "A job and its cap exist."],
  ["JobFunded(jobId, amount, balance)", "Escrow added (only the operator, never above the cap)."],
  ["AgentSet(jobId, agent)", "Agent key set; zero address = revoked."],
  ["ProviderSet(jobId, provider, allowed)", "Allow-list changed."],
  ["CapLowered(jobId, oldCap, newCap)", "Cap went down. It cannot go up."],
  ["Spent(jobId, provider, agent, kind, amount, memo, spentTotal, headroom)", "A provider was paid from the escrow."],
  ["SpendHeld(jobId, provider, agent, kind, amount, memo, reasons)", "A spend hit a limit; nothing moved."],
  ["Withdrawn(jobId, amount, balance)", "The operator took unspent funds back."],
  ["RewardPaid(jobId, payer, amount)", "Someone paid the reward; it went straight to the operator."],
  ["JobClosedOut(jobId, status, spent, rewardPaid, rewardDeclared, refunded, resultHash)", "Outcome recorded, remainder refunded."],
];

export default function DocsPage() {
  return (
    <>
      <PageHead kicker="Docs" title="How a job purse works.">
        <p className="lead">
          One contract, {CONTRACT_NAME}, on {CHAIN.name} ({CHAIN.id}).{" "}
          {purseLive() ? (
            <a href={explorerAddress(CONTRACTS.purse)} target="_blank" rel="noreferrer">
              {CONTRACTS.purse}
            </a>
          ) : (
            "Not deployed yet."
          )}
        </p>
      </PageHead>
      <div className="wrap sec-tight stack">
        <section className="panel">
          <h2 className="h3">The rule</h2>
          <pre className="code" style={{ marginTop: 12 }}>{`cap        = reward − minMargin            (fixed at open, can only be lowered)
headroom   = cap − spent
accept     = estimate ≤ headroom
net        = rewardPaid + rewardDeclared − spent`}</pre>
          <p className="body" style={{ marginTop: 12, fontSize: 15 }}>
            Funding is limited to the cap minus what was already spent and withdrawn, so the escrow can never hold more than the agent may use. The accept check is a read; it does not reserve anything.
          </p>
        </section>

        <section className="panel">
          <h2 className="h3">Roles and powers</h2>
          <div style={{ overflowX: "auto", marginTop: 12 }}><table className="tbl">
            <thead>
              <tr>
                <th>Call</th>
                <th>Who</th>
                <th>Effect</th>
              </tr>
            </thead>
            <tbody>
              {[
                ["openJob", "anyone (becomes operator)", "Creates the job, optional first funding, agent and up to 16 providers."],
                ["fund", "operator", "Adds escrow, never above the cap."],
                ["withdraw", "operator", "Takes unspent escrow back at any time, open or closed."],
                ["setAgent / setProvider", "operator", "Changes or revokes the agent key; edits the allow-list."],
                ["lowerCap", "operator", "Lowers the cap, never below what is spent."],
                ["close", "operator", "Succeeded / Failed / Cancelled, declared reward, result hash; refunds the rest."],
                ["spend", "agent key", "Pays an allow-listed provider, or records a held spend."],
                ["payReward", "anyone", "Forwards the reward to the operator and records it."],
              ].map(([c, w, e]) => (
                <tr key={c}>
                  <td className="mono">{c}</td>
                  <td>{w}</td>
                  <td>{e}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <p className="hint" style={{ marginTop: 10 }}>No owner, admin, pause, fee or upgrade. Nobody but the operator can move a job&apos;s escrow anywhere except to its allowed providers through the agent key.</p>
        </section>

        <section className="panel">
          <h2 className="h3">Reason bits</h2>
          <p className="hint" style={{ marginTop: 6 }}>Returned by checkSpend and spend. Limit bits (provider, cap, escrow, per-spend) make a spend held; the others make it revert with SpendRefused.</p>
          <div style={{ overflowX: "auto", marginTop: 12 }}><table className="tbl">
            <thead>
              <tr>
                <th className="r">Bit</th>
                <th>Meaning</th>
                <th>Effect</th>
              </tr>
            </thead>
            <tbody>
              {REASONS.map((r) => (
                <tr key={r.key}>
                  <td className="r num">{r.bit}</td>
                  <td>{r.words}</td>
                  <td>{r.hold ? <span className="tag hold">held</span> : <span className="tag no">reverts</span>}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </section>

        <section className="panel">
          <h2 className="h3">Events</h2>
          <div style={{ overflowX: "auto", marginTop: 12 }}><table className="tbl">
            <tbody>
              {EVENTS.map(([e, d]) => (
                <tr key={e}>
                  <td className="mono" style={{ fontSize: 12.5, wordBreak: "break-word" }}>{e}</td>
                  <td>{d}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <p className="hint" style={{ marginTop: 10 }}>jobId is indexed (topic1), so one job&apos;s ledger is a single eth_getLogs call. This site reads it that way.</p>
        </section>

        <section className="panel">
          <h2 className="h3">Assets and limits</h2>
          <ul className="body" style={{ marginTop: 10, paddingLeft: 18, fontSize: 15, display: "grid", gap: 6 }}>
            <li>HYPE (native) or an ERC-20 per job. The open-job form offers HYPE and USDC; a USDC job is two transactions (approve the purse for exactly the funding amount, then openJob pulls it). Other tokens go through the SDK call. Tokens that take a fee on transfer are refused; tokens that return nothing are accepted; rebasing tokens are not supported.</li>
            <li>A provider that rejects HYPE makes the spend revert, so nothing is lost or stuck.</li>
            <li>The reward is only known on-chain when paid through payReward. A reward declared at close is the operator&apos;s statement and is labelled that way.</li>
            <li>An estimate is the operator&apos;s or agent&apos;s number. NEV4 does not predict costs, prices or earnings.</li>
            <li>Nothing is priced in USD: {CHAIN.name} has no price feed this site trusts.</li>
          </ul>
          <p className="hint" style={{ marginTop: 10 }}>
            Check a deployment against this build: <Link href="/api/proof">/api/proof</Link> · status: <Link href="/api/health">/api/health</Link> · agents: <Link href="/sdk">SDK</Link>
          </p>
        </section>
      </div>
    </>
  );
}
