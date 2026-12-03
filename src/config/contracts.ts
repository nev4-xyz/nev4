import { isAddress } from "@/config/brand";

/*
 * NEV4's own contract on Elysium (chain 99901).
 *   purse  NevfourJobPurse (+ internal library NevfourCapMath, inlined): jobs with a hard spending cap (reward minus minimum
 *          margin), a HYPE or ERC-20 escrow per job, one agent key, an allow-list of providers paid straight from the escrow,
 *          spends past a limit held on-chain, outcome on close, unspent remainder back to the operator. No owner, admin, fee
 *          or upgrade.
 * Not deployed yet: the owner deploys it from /deploy (localhost only), then fills in the three values below and checks it
 * with   npm run verify-deployment -- --index <purse> --index-tx <tx>
 */
const DEPLOYED = {
  purse: "TBA",
  /** Block of the deployment transaction (log scans start here). */
  block: 0,
  /** Creation transaction. */
  tx: "",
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
