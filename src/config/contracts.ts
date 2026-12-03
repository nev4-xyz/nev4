import { isAddress } from "@/config/brand";

/*
 * NEV4's own contract on Elysium (chain 99901).
 *   purse  NevfourJobPurse (+ internal library NevfourCapMath, inlined): jobs with a hard spending cap (reward minus minimum
 *          margin), a HYPE or ERC-20 escrow per job, one agent key, an allow-list of providers paid straight from the escrow,
 *          spends past a limit held on-chain, outcome on close, unspent remainder back to the operator. No owner, admin, fee
 *          or upgrade.
 * Deployed 3 Dec 2026 by the owner; check it with
 *   npm run verify-deployment -- --index 0x239849b9e807af9ee79ea36d0a77ebcd8346c56d --index-tx <tx below>
 */
const DEPLOYED = {
  purse: "0x239849b9e807af9ee79ea36d0a77ebcd8346c56d",
  /** Elysium (L2) block of the deployment receipt, not the parent-chain block; log scans start here. */
  block: 16218399,
  /** Creation transaction. */
  tx: "0xa8108738100976e3ce2e1a6754a9b0308534de9cfbdfa82c0766f4f8227b0e29",
};

/**
 * Local tests only: NEXT_PUBLIC_NEVFOUR_TEST_CONTRACTS='{"purse":"0x…","block":1}' at build time points a second build at a
 * contract on an anvil chain. Never set it on Vercel.
 */
function testOverride(): typeof DEPLOYED | null {
  const raw = process.env.NEXT_PUBLIC_NEVFOUR_TEST_CONTRACTS;
  if (!raw) return null;
  try {
    const v = { ...DEPLOYED, ...(JSON.parse(raw) as Partial<typeof DEPLOYED>) };
    return isAddress(v.purse) ? v : null;
  } catch {
    return null;
  }
}

export const CONTRACTS = testOverride() ?? DEPLOYED;
export const purseLive = () => isAddress(CONTRACTS.purse);
export const CONTRACT_NAME = "NevfourJobPurse" as const;
