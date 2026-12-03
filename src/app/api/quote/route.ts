import { allowPublic, tooMany } from "@/lib/guard";
import { RpcError } from "@/lib/feeds/rpc";
import { bad, fail, ok } from "@/lib/server/respond";
import { quoteOnChain, type QuoteAnswer } from "@/lib/server/quote";
import { getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

/*
 * GET /api/quote?reward=<wei>&margin=<wei>&estimate=<wei>: the accept/skip rule answered by NevfourJobPurse's own code on
 * Elysium (see src/lib/server/quote.ts). Integers only (wei), at most 36 digits each. Rate limited per network and site-wide;
 * the same three numbers are answered from memory for 10 s.
 */
const memo = new Map<string, { at: number; value: QuoteAnswer }>();
const UINT = /^\d{1,36}$/;
const MAX_U128 = (1n << 128n) - 1n;

export async function GET(request: Request) {
  if (!(await allowPublic(getStore(), request, "quote", 40, 2000))) return tooMany();
  const u = new URL(request.url);
  const r = u.searchParams.get("reward") ?? "";
  const m = u.searchParams.get("margin") ?? "";
  const e = u.searchParams.get("estimate") ?? "";
  if (!UINT.test(r) || !UINT.test(m) || !UINT.test(e)) return bad("reward, margin and estimate must be whole numbers in wei.");
  const [reward, margin, estimate] = [BigInt(r), BigInt(m), BigInt(e)];
  if (reward > MAX_U128 || margin > MAX_U128 || estimate > MAX_U128) return bad("Amounts must fit in 128 bits.");
  if (margin > reward) return bad("The margin to keep is larger than the reward (the contract refuses it: MarginAboveReward).");
  const key = `${r}:${m}:${e}`;
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < 10_000) return ok(hit.value, 10);
  try {
    const value = await quoteOnChain(reward, margin, estimate);
    if (memo.size > 500) memo.clear();
    memo.set(key, { at: Date.now(), value });
    return ok(value, 10);
  } catch (err) {
    if (err instanceof RpcError && err.revert) return bad(`The contract refused: ${err.message.slice(0, 160)}`);
    return fail(err);
  }
}
