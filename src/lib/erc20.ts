import type { Abi } from "viem";

/*
 * The three ERC-20 calls the open-job form needs for a USDC job: read the operator's balance and the purse's allowance, and
 * approve the purse for the exact funding amount. The purse pulls the funding with transferFrom inside openJob.
 */
export const ERC20_ABI = [
  { type: "function", name: "balanceOf", stateMutability: "view", inputs: [{ name: "owner", type: "address" }], outputs: [{ name: "", type: "uint256" }] },
  {
    type: "function",
    name: "allowance",
    stateMutability: "view",
    inputs: [
      { name: "owner", type: "address" },
      { name: "spender", type: "address" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "approve",
    stateMutability: "nonpayable",
    inputs: [
      { name: "spender", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
] as const satisfies Abi;

/**
 * What an ERC-20 funding amount still needs before openJob can pull it:
 *   ready    nothing (amount 0, or balance and allowance both cover it)
 *   unknown  balance or allowance not read yet
 *   short    the wallet holds less than the amount (`short` = the missing part); no approve is offered
 *   approve  balance covers it, allowance does not: approve exactly `amount`, then open
 */
export type FundingPlan =
  | { step: "ready" }
  | { step: "unknown" }
  | { step: "short"; short: bigint }
  | { step: "approve"; approve: bigint };

export function erc20FundingPlan(amount: bigint, balance: bigint | null, allowance: bigint | null): FundingPlan {
  if (amount === 0n) return { step: "ready" };
  if (balance === null || allowance === null) return { step: "unknown" };
  if (balance < amount) return { step: "short", short: amount - balance };
  if (allowance < amount) return { step: "approve", approve: amount };
  return { step: "ready" };
}
