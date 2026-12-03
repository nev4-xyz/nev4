import { notFound } from "next/navigation";
import { CHAIN } from "@/config/brand";
import { JobReport } from "@/components/jobs/JobReport";
import { PageHead } from "@/components/site/PageHead";
import { pageMeta } from "@/lib/seo";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return pageMeta({
    path: `/jobs/${id}`,
    title: `Job #${id} | NEV4`,
    description: `Job #${id} in NevfourJobPurse on ${CHAIN.name}: cap, escrow, every paid and held spend, reward received and net result, read from the chain.`,
  });
}

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id) || Number(id) < 1) notFound();
  return (
    <>
      <PageHead kicker={`Job #${id}`} title="Cap, spends and what it earned." />
      <div className="wrap sec-tight">
        <JobReport id={Number(id)} />
      </div>
    </>
  );
}
