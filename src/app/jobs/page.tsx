import { CHAIN } from "@/config/brand";
import { JobsList } from "@/components/jobs/JobsList";
import { PageHead } from "@/components/site/PageHead";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/jobs",
  title: "Jobs on chain | NEV4",
  description: `Every job opened in NevfourJobPurse on ${CHAIN.name}: cap, spent, escrow, held spends and status, read live from the chain.`,
});

export default function JobsPage() {
  return (
    <>
      <PageHead kicker="Jobs" title={`Jobs on ${CHAIN.name}`}>
        <p className="lead">Read live from NevfourJobPurse. Nothing on this page is stored by the site.</p>
      </PageHead>
      <div className="wrap sec-tight">
        <JobsList />
      </div>
    </>
  );
}
