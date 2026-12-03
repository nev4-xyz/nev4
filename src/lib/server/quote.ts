import "server-only";
import { decodeFunctionResult, encodeFunctionData, type Hex } from "viem";
import { CONTRACTS, purseLive } from "@/config/contracts";
import { PURSE_ABI } from "@/lib/abi";
import { rpc } from "@/lib/feeds/rpc";
import ARTIFACTS from "@/lib/contracts/artifacts.json";

/*
 * Runs NevfourJobPurse.quote(reward, minMargin, estimate) on an Elysium node. Once the purse is deployed the call goes to it;
 * before that, the same call runs this build's runtime bytecode on Elysium through an eth_call state override at a fixed
 * scratch address (nothing is written, nothing is deployed). Either way the answer comes from the contract code, not from
 * the site's own arithmetic, and the response says which of the two ran.
 */

export const SCRATCH = "0x00000000000000000000000000000000004e5634" as const;
const RUNTIME = (ARTIFACTS as { contracts: { NevfourJobPurse: { runtime: string } } }).contracts.NevfourJobPurse.runtime;

export type QuoteAnswer = {
  cap: string;
  accept: boolean;
  marginIfEstimate: string;
  ranOn: "deployed purse" | "build bytecode (state override)";
  address: string;
  block: number | null;
};

export async function quoteOnChain(reward: bigint, minMargin: bigint, estimate: bigint): Promise<QuoteAnswer> {
  const live = purseLive();
  const to = live ? CONTRACTS.purse : SCRATCH;
  const data = encodeFunctionData({ abi: PURSE_ABI, functionName: "quote", args: [reward, minMargin, estimate] });
  const block = await rpc<string>("eth_blockNumber", []).catch(() => null);
  const tag = block ?? "latest";
  const params: unknown[] = live ? [{ to, data }, tag] : [{ to, data }, tag, { [SCRATCH]: { code: RUNTIME } }];
  const raw = await rpc<Hex>("eth_call", params);
  const [cap, accept, margin] = decodeFunctionResult({ abi: PURSE_ABI, functionName: "quote", data: raw }) as readonly [bigint, boolean, bigint];
  return {
    cap: cap.toString(),
    accept,
    marginIfEstimate: margin.toString(),
    ranOn: live ? "deployed purse" : "build bytecode (state override)",
    address: to,
    block: block ? Number(BigInt(block)) : null,
  };
}
