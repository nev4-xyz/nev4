import { NextResponse } from "next/server";
import { purseLive } from "@/config/contracts";
import { allowPublic, tooMany } from "@/lib/guard";
import { fail, ok } from "@/lib/server/respond";
import { latestJobs } from "@/lib/server/purse";
import { getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

/* GET /api/jobs: the newest 30 jobs of NevfourJobPurse, read from Elysium. Memoised 8 s, one read in flight. */
let memo: { at: number; value: unknown } | null = null;
let inflight: Promise<unknown> | null = null;

export async function GET(request: Request) {
  if (!(await allowPublic(getStore(), request, "jobs", 60, 1500))) return tooMany();
  if (!purseLive()) return NextResponse.json({ deployed: false, total: 0, jobs: [] }, { headers: { "cache-control": "public, max-age=0, s-maxage=30" } });
  try {
    if (!memo || Date.now() - memo.at > 8_000) {
      inflight ??= latestJobs(30)
        .then((v) => {
          memo = { at: Date.now(), value: { deployed: true, ...v, readAt: Date.now() } };
          return memo.value;
        })
        .finally(() => {
          inflight = null;
        });
      await inflight;
    }
    return ok(memo!.value, 8);
  } catch (e) {
    return fail(e);
  }
}
