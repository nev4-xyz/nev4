import { NextResponse } from "next/server";
import { purseLive } from "@/config/contracts";
import { allowPublic, tooMany } from "@/lib/guard";
import { bad, fail, ok } from "@/lib/server/respond";
import { jobLedger, readJobs } from "@/lib/server/purse";
import { getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";
export const maxDuration = 25;

/* GET /api/job/<id>: one job's state and its full ledger (every event, oldest first), read from Elysium. Memoised 6 s per id. */
const memo = new Map<number, { at: number; value: unknown }>();

export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!(await allowPublic(getStore(), request, "job", 90, 2000))) return tooMany();
  const { id: raw } = await ctx.params;
  if (!/^\d{1,9}$/.test(raw) || Number(raw) < 1) return bad("Job id must be a positive whole number.");
  const id = Number(raw);
  if (!purseLive()) return NextResponse.json({ deployed: false }, { status: 404, headers: { "cache-control": "no-store" } });
  const hit = memo.get(id);
  if (hit && Date.now() - hit.at < 6_000) return ok(hit.value, 6);
  try {
    const [jobs, ledger] = await Promise.all([readJobs([id]), jobLedger(id)]);
    if (!jobs.length) return NextResponse.json({ deployed: true, found: false }, { status: 200, headers: { "cache-control": "public, max-age=0, s-maxage=10" } });
    const value = { deployed: true, found: true, job: jobs[0], ledger, readAt: Date.now() };
    if (memo.size > 300) memo.clear();
    memo.set(id, { at: Date.now(), value });
    return ok(value, 6);
  } catch (e) {
    return fail(e);
  }
}
