import { CHAIN } from "@/config/brand";
import { OpenJobForm } from "@/components/jobs/OpenJobForm";
import { PageHead } from "@/components/site/PageHead";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/jobs/new",
  title: "Open a job | NEV4",
  description: `Open an AI agent job on ${CHAIN.name}: reward and margin set a hard spending cap, escrow the budget in HYPE or USDC, name the agent key and the providers it may pay.`,
});

export default function NewJobPage() {
  return (
    <>
      <PageHead kicker="Open a job" title="Reward minus margin is the cap.">
        <p className="lead">Everything you set here is enforced by NevfourJobPurse. You keep the power to withdraw unspent funds, revoke the agent key and close the job at any time.</p>
      </PageHead>
      <div className="wrap sec-tight">
        <OpenJobForm />
      </div>
    </>
  );
}
