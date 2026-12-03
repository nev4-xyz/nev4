// Single place to change project identity. Everything on the site reads from here.
// To publish the real contract address, replace the value of CA below. The header pill, the footer, the token page
// and every explorer link derive from it. Anything that is not a 0x + 40 hex address is treated as "not launched yet".

/** Contract address of $NEV4 on Elysium. "TBA" until the token exists. */
const CA: string = "TBA";

/**
 * True once the domain points at this deployment. While false, the production *.vercel.app host is served as is (kept
 * out of search with noindex) instead of redirecting to a domain that does not serve the site.
 * 3 Dec 2026: nev4.xyz serves this deployment (/api/health commit matched), so the vercel.app host redirects.
 */
export const DOMAIN_LIVE = true;

export const isAddress = (v: string): v is `0x${string}` => /^0x[0-9a-fA-F]{40}$/.test(v);

const NAME = "NEV4";
const SHORT = "NEV4";
const SLUG = "nevfour";
/** Shown upper case everywhere. The only place the ticker is written. */
const TICKER = "NEV4";
const DOMAIN = "nev4.xyz";
/** X account of the project (named by the owner on 3 Dec 2026). Empty would hide every X link and meta tag. */
const X_HANDLE: string = "nev4_xyz";

export const BRAND = {
  name: NAME,
  short: SHORT,
  slug: SLUG,
  ticker: TICKER,
  symbol: `$${TICKER}`,
  domain: DOMAIN,
  url: `https://${DOMAIN}`,
  tokenName: "NEV4",
  slogan: "Job budgets for AI agents on Elysium.",
  tagline: "Set a spending cap and see what each task earns after costs.",
  category: "Spending caps and cost ledgers for AI agent jobs",
  chainName: "Elysium",
  description: `${NAME} puts a hard spending cap on each AI agent job: reward minus the margin you keep. You escrow the budget in HYPE on Elysium, the agent's key pays allow-listed data and compute providers straight from it, any spend past the cap is held on-chain instead of paid, and the closed job shows the reward received, every cost and the net result. NevfourJobPurse has no owner, no fee and no upgrade path.`,
  x: X_HANDLE ? `https://x.com/${X_HANDLE}` : "",
  hasX: X_HANDLE.length > 0,
  xHandle: X_HANDLE ? `@${X_HANDLE}` : "",
  // Public source repository: none yet (hidden until the owner creates it).
  github: "https://github.com/",
  ca: CA,
  /** Fallback address for private security reports. */
  securityEmail: `security@${DOMAIN}`,
} as const;

/** True once BRAND.github points at an actual repository, not the bare host. */
export const hasGithub = /^https:\/\/github\.com\/[^/]+\/[^/]+/.test(BRAND.github);

// Public endpoint by default. An operator can point the site at a private RPC with ELYSIUM_RPC_URL (server) /
// NEXT_PUBLIC_ELYSIUM_RPC_URL (browser). Both are optional.
const PUBLIC_RPC = "https://rpc.elysium.kinetiq.xyz";

/*
 * Elysium facts checked from this machine on 3 Dec 2026: chain id 0x1863d (99901), gas token HYPE, head block ~15.9 M,
 * eth_getLogs answers from block 0 with no range limit (up to 10,000 logs), eth_call accepts a state override (used by
 * /api/quote to run this build's bytecode before the purse is deployed). One public RPC; no Chainlink, so nothing is priced
 * in USD. Tokens with code: USDC 0xb47c4C8F73F009CC0C0d3f92B388d13E293F0B65, WHYPE 0xbA876237B0F021A6c6D852d6c26E107997cC5E81.
 */
export const CHAIN = {
  id: 99901,
  hex: "0x1863d",
  name: "Elysium",
  nativeSymbol: "HYPE",
  decimals: 18,
  publicRpc: PUBLIC_RPC,
  rpc: process.env.NEXT_PUBLIC_ELYSIUM_RPC_URL || PUBLIC_RPC,
  /** Read fallback for the browser (the public host; a private endpoint, when set, is tried first). */
  fallbackRpc: PUBLIC_RPC,
  explorer: "https://elysium.kinetiq.xyz",
} as const;

/** wallet_addEthereumChain parameters: the gas token is named HYPE, never "Ether". */
export function addChainParams() {
  return {
    chainId: CHAIN.hex,
    chainName: CHAIN.name,
    rpcUrls: [CHAIN.publicRpc],
    blockExplorerUrls: [CHAIN.explorer],
    nativeCurrency: { name: CHAIN.nativeSymbol, symbol: CHAIN.nativeSymbol, decimals: CHAIN.decimals },
  };
}

/** RPC for server code: the private endpoint when set, else the public one. */
export function serverRpc() {
  return process.env.ELYSIUM_RPC_URL || process.env.NEXT_PUBLIC_ELYSIUM_RPC_URL || PUBLIC_RPC;
}

export const TOKEN = {
  get isLive() {
    return isAddress(BRAND.ca);
  },
  get explorerUrl() {
    return isAddress(BRAND.ca) ? explorerToken(BRAND.ca) : null;
  },
};

export function explorerAddress(address: string) {
  return `${CHAIN.explorer}/address/${address}`;
}
export function explorerToken(address: string) {
  return `${CHAIN.explorer}/token/${address}`;
}
export function explorerTx(hash: string) {
  return `${CHAIN.explorer}/tx/${hash}`;
}
export function shortAddress(address: string, head = 6, tail = 4) {
  if (address.length <= head + tail + 2) return address;
  return `${address.slice(0, head)}…${address.slice(-tail)}`;
}

/** Chart links: DEXTools (the owner's choice for charts), Elysium slug "elysium". */
export const DEXTOOLS_CHAIN = "elysium";
export function chartUrl(address: string): string | null {
  return isAddress(address) ? `https://www.dextools.io/app/en/${DEXTOOLS_CHAIN}/pair-explorer/${address.toLowerCase()}` : null;
}

/**
 * Where $NEV4 launches: TBA in public copy (statements say "launchpad TBA"). Internal note: Montra on Elysium is the
 * likely launchpad, as for the owner's other Elysium launches. Until the CA is real the buy button says "At launch" and
 * links nowhere. NEV4 itself never needs the token: every job, spend and report works without it.
 */
export const LAUNCHPAD = {
  name: "Montra",
  tokenUrl: (address: string) => `https://montramarkets.xyz/token/${address.toLowerCase()}`,
} as const;

export function buyUrl(): string | null {
  return isAddress(BRAND.ca) ? LAUNCHPAD.tokenUrl(BRAND.ca) : null;
}
