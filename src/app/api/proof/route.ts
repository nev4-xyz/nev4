import { BRAND, CHAIN, TOKEN, hasGithub } from "@/config/brand";
import { CONTRACTS, CONTRACT_NAME, purseLive } from "@/config/contracts";
import { allowPublic, tooMany } from "@/lib/guard";
import { getStore } from "@/lib/server/store";
import { purseTotals } from "@/lib/server/purse";
import { rpc, rpcBatch } from "@/lib/feeds/rpc";
import { ok } from "@/lib/server/respond";
import ARTIFACTS from "@/lib/contracts/artifacts.json";
import { creationSha256 } from "@/lib/creationHash";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/*
 * GET /api/proof: what anyone can check about this deployment in one request: chain id answered by the RPC, latest block,
 * the purse address with whether code is there, job count, HYPE in escrow and event counts from its own state and logs, the
 * sha256 of the build's creation code (compare with `npm run verify-deployment`), the token address, the commit and the source.
 * Memoised 15 s, single flight.
 */
// Over the creation code bytes (hex-decoded), so it matches `sha256sum` of the raw bytecode file.
const CREATION_SHA256 = creationSha256((ARTIFACTS as { contracts: { NevfourJobPurse: { creation: string } } }).contracts.NevfourJobPurse.creation);

let memo: { at: number; value: unknown } | null = null;
let inflight: Promise<unknown> | null = null;

async function build() {
  let chainId: number | null = null;
  let latest: number | null = null;
  let code: boolean | null = null;
  try {
    const r = await rpcBatch<string>([
      { method: "eth_chainId", params: [] },
      { method: "eth_blockNumber", params: [] },
      { method: "eth_getCode", params: [purseLive() ? CONTRACTS.purse : "0x0000000000000000000000000000000000000000", "latest"] },
    ]);
    chainId = typeof r[0] === "string" ? Number(BigInt(r[0])) : null;
    latest = typeof r[1] === "string" ? Number(BigInt(r[1])) : null;
    code = purseLive() ? typeof r[2] === "string" && r[2].length > 2 : null;
  } catch {
    // reported as null below
  }
  // A busy node can drop one entry of a batch; ask for the block number once on its own before reporting null.
  if (latest === null) {
    try {
      const b = await rpc<string>("eth_blockNumber", []);
      latest = typeof b === "string" ? Number(BigInt(b)) : null;
    } catch {
      // stays null
    }
  }
  let totals: unknown = null;
  if (purseLive()) {
    try {
      totals = await purseTotals();
    } catch {
      totals = null;
    }
  }
  return {
    site: BRAND.url,
    chain: { name: CHAIN.name, expectedChainId: CHAIN.id, chainIdFromRpc: chainId, latestBlock: latest, explorer: CHAIN.explorer },
    contracts: {
      [CONTRACT_NAME]: purseLive()
        ? { address: CONTRACTS.purse, deployBlock: CONTRACTS.block, deployTx: CONTRACTS.tx || null, hasCode: code, events: `${CHAIN.explorer}/address/${CONTRACTS.purse}?tab=logs` }
        : { address: null, status: "not deployed yet" },
    },
    build: { creationSha256: CREATION_SHA256, compiler: "solc 0.8.28, via-ir, 200 runs, evm paris" },
    purse: totals,
    token: { symbol: BRAND.symbol, address: TOKEN.isLive ? BRAND.ca : null, status: TOKEN.isLive ? "live" : "not published" },
    source: { repository: hasGithub ? BRAND.github : null },
    commit: process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.NEXT_PUBLIC_COMMIT ?? null,
    readAt: Date.now(),
  };
}

export async function GET(request: Request) {
  if (!(await allowPublic(getStore(), request, "proof", 20, 600))) return tooMany();
  if (!memo || Date.now() - memo.at > 15_000) {
    inflight ??= build()
      .then((value) => {
        memo = { at: Date.now(), value };
        return value;
      })
      .finally(() => {
        inflight = null;
      });
    await inflight;
  }
  return ok(memo!.value, 10);
}
