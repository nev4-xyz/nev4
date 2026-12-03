import Link from "next/link";
import { PageHead } from "@/components/site/PageHead";

export default function NotFound() {
  return (
    <>
      <PageHead kicker="404" title="No job was opened at this address." />
      <div className="wrap sec-tight">
        <Link href="/jobs" className="btn btn-light">
          See the jobs on chain
        </Link>
      </div>
    </>
  );
}
