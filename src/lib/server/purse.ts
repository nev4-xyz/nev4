import "server-only";
import { decodeEventLog, decodeFunctionResult, encodeFunctionData, type Hex } from "viem";
import { CONTRACTS, purseLive } from "@/config/contracts";
import { PURSE_ABI } from "@/lib/abi";
import { rpc, rpcBatch, rpcCapped } from "@/lib/feeds/rpc";
import { jobFromRaw, type JobView, type LedgerEntry } from "@/lib/purse";

/*
 * Reads of NevfourJobPurse for the site. Everything comes from the chain: eth_call for job state, eth_getLogs (Elysium answers
 * from the deploy block with no range limit, up to 10,000 logs) for a job's ledger, eth_getBlockByNumber for event times.
 * A read that fails is reported as an error, never guessed.
 */

const call = (fn: string, args: readonly unknown[] = []) => ({
  method: "eth_call",
  params: [{ to: CONTRACTS.purse, data: encodeFunctionData({ abi: PURSE_ABI, functionName: fn, args } as never) }, "latest"],
});
const decode = <T>(fn: string, data: unknown): T | null => {
  if (typeof data !== "string" || data.length <= 2) return null;
  try {
    return decodeFunctionResult({ abi: PURSE_ABI, functionName: fn, data: data as Hex } as never) as T;
  } catch {
    return null;
  }
};

export async function jobCount(): Promise<number> {
  const r = await rpc<string>("eth_call", call("jobCount").params);
  const n = decode<bigint>("jobCount", r);
  if (n === null) throw new Error("jobCount unreadable");
  return Number(n);
}

/** Jobs by id (missing ids are skipped). Two reads per job: getJob and spentByKind. */
export async function readJobs(ids: number[]): Promise<JobView[]> {
  const out: JobView[] = [];
  for (let i = 0; i < ids.length; i += 10) {
    const chunk = ids.slice(i, i + 10);
    const res = await rpcBatch<unknown>(chunk.flatMap((id) => [call("getJob", [BigInt(id)]), call("spentByKind", [BigInt(id)]), call("balanceOf", [BigInt(id)])]));
    chunk.forEach((id, k) => {
      const raw = decode<Record<string, unknown>>("getJob", res[k * 3]);
      const kinds = decode<readonly bigint[]>("spentByKind", res[k * 3 + 1]);
      const bal = decode<bigint>("balanceOf", res[k * 3 + 2]);
      if (!raw || (raw.operator as string) === "0x0000000000000000000000000000000000000000") return;
      out.push(jobFromRaw(id, raw, kinds ?? [0n, 0n, 0n], bal ?? 0n));
    });
  }
  return out;
}

/** The newest `limit` jobs, newest first. */
export async function latestJobs(limit = 30): Promise<{ total: number; jobs: JobView[] }> {
  const total = await jobCount();
  const ids: number[] = [];
  for (let id = total; id >= 1 && ids.length < limit; id--) ids.push(id);
  return { total, jobs: await readJobs(ids) };
}

const LOG_CAP = 2_500_000;
const tooLarge = () => new Error("This job has more ledger rows than one read returns; open it on the explorer.");

/** Every event of one job, oldest first, with block time and tx hash. */
export async function jobLedger(id: number): Promise<LedgerEntry[]> {
  const topic = `0x${BigInt(id).toString(16).padStart(64, "0")}`;
  const logs = await rpcCapped<{ topics: Hex[]; data: Hex; blockNumber: string; transactionHash: Hex; logIndex: string }[]>(
    "eth_getLogs",
    [{ address: CONTRACTS.purse, fromBlock: `0x${Math.max(0, CONTRACTS.block).toString(16)}`, toBlock: "latest", topics: [null, topic] }],
    LOG_CAP,
    tooLarge,
  );
  const blocks = [...new Set(logs.map((l) => l.blockNumber))].slice(0, 200);
  const times = new Map<string, number>();
  if (blocks.length) {
    const b = await rpcBatch<{ timestamp?: string } | null>(blocks.map((n) => ({ method: "eth_getBlockByNumber", params: [n, false] })));
    blocks.forEach((n, i) => {
      const t = b[i]?.timestamp;
      if (t) times.set(n, Number(BigInt(t)));
    });
  }
  const out: LedgerEntry[] = [];
  for (const l of logs) {
    try {
      const ev = decodeEventLog({ abi: PURSE_ABI, data: l.data, topics: l.topics as [Hex, ...Hex[]] });
      const args: Record<string, string | number | boolean> = {};
      for (const [k, v] of Object.entries((ev.args ?? {}) as Record<string, unknown>)) {
        args[k] = typeof v === "bigint" ? v.toString() : (v as string | number | boolean);
      }
      out.push({ event: ev.eventName, args, block: Number(BigInt(l.blockNumber)), logIndex: Number(BigInt(l.logIndex)), tx: l.transactionHash, time: times.get(l.blockNumber) ?? null });
    } catch {
      // not one of ours
    }
  }
  return out.sort((a, b) => a.block - b.block || a.logIndex - b.logIndex);
}

/** Totals for /api/proof: job count, HYPE in escrow, and event counts by name from the deploy block. */
export async function purseTotals() {
  if (!purseLive()) return null;
  const [count, esc] = await rpcBatch<string>([call("jobCount"), call("escrowed", ["0x0000000000000000000000000000000000000000"])]);
  const logs = await rpcCapped<{ topics: Hex[]; data: Hex }[]>(
    "eth_getLogs",
    [{ address: CONTRACTS.purse, fromBlock: `0x${Math.max(0, CONTRACTS.block).toString(16)}`, toBlock: "latest" }],
    LOG_CAP,
    () => new Error("too many logs"),
  ).catch(() => null);
  const events: Record<string, number> = {};
  for (const l of logs ?? []) {
    try {
      const ev = decodeEventLog({ abi: PURSE_ABI, data: l.data, topics: l.topics as [Hex, ...Hex[]] });
      events[ev.eventName] = (events[ev.eventName] ?? 0) + 1;
    } catch {
      // skip
    }
  }
  return {
    jobs: decode<bigint>("jobCount", count)?.toString() ?? null,
    escrowHypeWei: decode<bigint>("escrowed", esc)?.toString() ?? null,
    events: logs ? events : null,
  };
}
