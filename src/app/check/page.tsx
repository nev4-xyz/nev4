import { CHAIN } from "@/config/brand";
import { AcceptCheck } from "@/components/check/AcceptCheck";
import { JobCheck } from "@/components/check/JobCheck";
import { PageHead } from "@/components/site/PageHead";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/check",
  title: "Accept check | NEV4",
  description: `Accept or skip a job before any spend: reward, margin to keep and cost estimate, answered by NevfourJobPurse's quote() on ${CHAIN.name}, or canAccept() for a job already open.`,
});

export default function CheckPage() {
  return (
    <>
      <PageHead kicker="Accept check" title="Will this job leave your margin?">
        <p className="lead">
          The rule is one line: accept when the cost estimate fits under the cap (reward minus the margin you keep). The answer below comes from the contract&apos;s own code on {CHAIN.name}, not only from this page&apos;s arithmetic.
        </p>
      </PageHead>
      <div className="wrap sec-tight stack">
        <section className="panel">
          <h2 className="h3" style={{ marginBottom: 16 }}>
            Before a job exists
          </h2>
          <AcceptCheck />
        </section>
        <section className="panel">
          <h2 className="h3" style={{ marginBottom: 6 }}>
            For a job already open
          </h2>
          <p className="muted" style={{ marginTop: 0, fontSize: 14 }}>
            canAccept(job, estimate) also counts what the job has already spent and tells you whether the escrow holds enough.
          </p>
          <JobCheck />
        </section>
      </div>
    </>
  );
}
