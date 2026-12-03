import { formatUnits, keccak256, parseUnits, stringToBytes, toHex, type Hex } from "viem";

/*
 * Shared (browser + server) view of NevfourJobPurse: types, the cap arithmetic of NevfourCapMath mirrored in TypeScript (the
 * site shows numbers before a transaction exists; tests pin it to the contract's results), reason bits in plain words,
 * memo and spec helpers.
 */

export const STATUS = ["Open", "Succeeded", "Failed", "Cancelled"] as const;
export const KIND = ["Data", "Compute", "Other"] as const;
export type Status = (typeof STATUS)[number];
export type Kind = (typeof KIND)[number];

export const ZERO = "0x0000000000000000000000000000000000000000" as const;

/** Reason bits from NevfourCapMath, in the order of the contract. */
export const REASONS: { bit: number; key: string; words: string; hold: boolean }[] = [
  { bit: 1 << 0, key: "R_NO_JOB", words: "no such job", hold: false },
  { bit: 1 << 1, key: "R_CLOSED", words: "the job is closed", hold: false },
  { bit: 1 << 2, key: "R_EXPIRED", words: "the job's deadline has passed", hold: false },
  { bit: 1 << 3, key: "R_NOT_AGENT", words: "this address is not the job's agent key", hold: false },
  { bit: 1 << 4, key: "R_PROVIDER", words: "the provider is not on the job's allow-list", hold: true },
  { bit: 1 << 5, key: "R_ZERO", words: "the amount is zero", hold: false },
  { bit: 1 << 6, key: "R_OVER_CAP", words: "it would pass the spending cap", hold: true },
  { bit: 1 << 7, key: "R_UNDERFUNDED", words: "the escrow holds less than the amount", hold: true },
  { bit: 1 << 8, key: "R_OVER_PER_SPEND", words: "it is above the per-spend limit", hold: true },
];
export const HOLD_MASK = REASONS.filter((r) => r.hold).reduce((m, r) => m | r.bit, 0);

export function reasonWords(bits: number): string[] {
  return REASONS.filter((r) => (bits & r.bit) !== 0).map((r) => r.words);
}

/** What spend() does with these reason bits: pay, hold (recorded, not paid) or revert. */
export function spendOutcome(bits: number): "pay" | "hold" | "revert" {
  if (bits === 0) return "pay";
  return (bits & ~HOLD_MASK) !== 0 ? "revert" : "hold";
}

// ---------------------------------------------------------------- cap math (mirror of NevfourCapMath)

export class MarginAboveReward extends Error {
  constructor() {
    super("The margin to keep is larger than the reward.");
  }
}

export function capOf(reward: bigint, minMargin: bigint): bigint {
  if (minMargin > reward) throw new MarginAboveReward();
  return reward - minMargin;
}

export const headroom = (cap: bigint, spent: bigint) => (spent >= cap ? 0n : cap - spent);

/** The contract's quote(): cap, accept, reward minus estimate. */
export function quote(reward: bigint, minMargin: bigint, estimate: bigint) {
  const cap = capOf(reward, minMargin);
  return { cap, accept: estimate <= cap, marginIfEstimate: reward - estimate };
}

export function limitBits(cap: bigint, spent: bigint, balance: bigint, maxPerSpend: bigint, amount: bigint): number {
  let r = 0;
  if (amount === 0n) r |= 1 << 5;
  if (maxPerSpend !== 0n && amount > maxPerSpend) r |= 1 << 8;
  if (spent + amount > cap) r |= 1 << 6;
  if (amount > balance) r |= 1 << 7;
  return r;
}

// ---------------------------------------------------------------- job view

export type JobView = {
  id: number;
  operator: Hex;
  agent: Hex;
  token: Hex;
  status: Status;
  openedAt: number;
  deadline: number;
  closedAt: number;
  reward: string;
  minMargin: string;
  cap: string;
  maxPerSpend: string;
  funded: string;
  spent: string;
  withdrawn: string;
  rewardPaid: string;
  rewardDeclared: string;
  spendCount: number;
  heldCount: number;
  specHash: Hex;
  resultHash: Hex;
  balance: string;
  spentByKind: [string, string, string];
  /** rewardPaid + rewardDeclared - spent, signed decimal string */
  net: string;
};

export type LedgerEntry = {
  event: string;
  args: Record<string, string | number | boolean>;
  block: number;
  logIndex: number;
  tx: Hex;
  time: number | null;
};

const big = (v: unknown) => (typeof v === "bigint" ? v : BigInt(String(v ?? 0)));

export function jobFromRaw(id: number, raw: Record<string, unknown>, kinds: readonly bigint[], balance: bigint): JobView {
  const spent = big(raw.spent);
  const net = big(raw.rewardPaid) + big(raw.rewardDeclared) - spent;
  return {
    id,
    operator: raw.operator as Hex,
    agent: raw.agent as Hex,
    token: raw.token as Hex,
    status: STATUS[Number(raw.status)] ?? "Open",
    openedAt: Number(raw.openedAt),
    deadline: Number(raw.deadline),
    closedAt: Number(raw.closedAt),
    reward: big(raw.reward).toString(),
    minMargin: big(raw.minMargin).toString(),
    cap: big(raw.cap).toString(),
    maxPerSpend: big(raw.maxPerSpend).toString(),
    funded: big(raw.funded).toString(),
    spent: spent.toString(),
    withdrawn: big(raw.withdrawn).toString(),
    rewardPaid: big(raw.rewardPaid).toString(),
    rewardDeclared: big(raw.rewardDeclared).toString(),
    spendCount: Number(raw.spendCount),
    heldCount: Number(raw.heldCount),
    specHash: raw.specHash as Hex,
    resultHash: raw.resultHash as Hex,
    balance: balance.toString(),
    spentByKind: [big(kinds[0]).toString(), big(kinds[1]).toString(), big(kinds[2]).toString()],
    net: net.toString(),
  };
}

// ---------------------------------------------------------------- amounts, memo, spec

/** HYPE amounts: 18 decimals. Never more than 6 shown digits after the point, trailing zeros removed. */
export function hype(wei: string | bigint, digits = 6): string {
  const v = typeof wei === "bigint" ? wei : BigInt(wei);
  const neg = v < 0n;
  const s = formatUnits(neg ? -v : v, 18);
  const [i, f = ""] = s.split(".");
  const frac = f.slice(0, digits).replace(/0+$/, "");
  return `${neg ? "−" : ""}${Number(i).toLocaleString("en-US")}${frac ? `.${frac}` : ""}`;
}

/**
 * Parses a decimal amount typed by a person into base units of a token with `decimals` decimals. Null when it is not a plain
 * non-negative number, or when it has more fraction digits than the token can hold (never rounded silently).
 */
export function parseAmountText(text: string, decimals: number): bigint | null {
  const t = text.trim().replace(/,/g, "");
  if (!/^\d{1,12}(\.\d*)?$/.test(t)) return null;
  const frac = t.split(".")[1] ?? "";
  if (frac.length > decimals) return null;
  try {
    return parseUnits(t.endsWith(".") ? t.slice(0, -1) : t, decimals);
  } catch {
    return null;
  }
}

/** Parses a decimal HYPE amount typed by a person; null when it is not a plain non-negative number. */
export const parseHype = (text: string): bigint | null => parseAmountText(text, 18);

/** A memo is bytes32: short ASCII text (≤ 31 chars) stored right-padded, or a 0x hash pasted as is. */
export function memoToBytes32(text: string): Hex {
  const t = text.trim();
  if (/^0x[0-9a-fA-F]{64}$/.test(t)) return t.toLowerCase() as Hex;
  const bytes = stringToBytes(t.slice(0, 31));
  return toHex(bytes, { size: 32 });
}

/** Shows a bytes32 memo as text when it is printable ASCII, else as a short hash. */
export function memoText(word: string): string {
  if (!/^0x[0-9a-fA-F]{64}$/.test(word) || /^0x0{64}$/.test(word)) return "";
  const bytes = word.slice(2).match(/../g)!.map((h) => parseInt(h, 16));
  const end = bytes.findIndex((b) => b === 0);
  const body = end === -1 ? bytes : bytes.slice(0, end);
  const printable = body.length > 0 && body.every((b) => b >= 32 && b < 127) && bytes.slice(body.length).every((b) => b === 0);
  return printable ? String.fromCharCode(...body) : `${word.slice(0, 10)}…${word.slice(-6)}`;
}

/** The job description stays off-chain; its keccak256 is what openJob records. */
export const specHashOf = (text: string): Hex => keccak256(stringToBytes(text.trim()));

/** Tokens the site knows on Elysium (read on chain 3 Dec 2026). Anything else is shown in raw token units. */
export const USDC = "0xb47c4c8f73f009cc0c0d3f92b388d13e293f0b65" as const;

export const KNOWN_TOKENS: Record<string, { symbol: string; decimals: number }> = {
  [ZERO]: { symbol: "HYPE", decimals: 18 },
  [USDC]: { symbol: "USDC", decimals: 6 },
  "0xba876237b0f021a6c6d852d6c26e107997cc5e81": { symbol: "WHYPE", decimals: 18 },
};

/** An amount of a job's asset with its symbol: "0.07 HYPE", "1.5 USDC", or "1500000 units" for an unknown token. */
export function amountText(token: string, v: string | bigint, withSymbol = true, digits = 6): string {
  const t = KNOWN_TOKENS[token.toLowerCase()];
  const n = typeof v === "bigint" ? v : BigInt(v);
  if (!t) return `${n.toString()}${withSymbol ? " units" : ""}`;
  const neg = n < 0n;
  const s = formatUnits(neg ? -n : n, t.decimals);
  const [i, f = ""] = s.split(".");
  const frac = f.slice(0, digits).replace(/0+$/, "");
  return `${neg ? "−" : ""}${Number(i).toLocaleString("en-US")}${frac ? `.${frac}` : ""}${withSymbol ? ` ${t.symbol}` : ""}`;
}

/** The assets the open-job form offers: native HYPE and Elysium USDC. Other ERC-20 jobs go through the SDK call. */
export const FORM_ASSETS = {
  HYPE: { token: ZERO, symbol: "HYPE", decimals: 18 },
  USDC: { token: USDC, symbol: "USDC", decimals: 6 },
} as const;
export type FormAsset = keyof typeof FORM_ASSETS;

/** Symbol of a job's asset for labels: HYPE, USDC, WHYPE, or "units" for a token the site does not know. */
export const symbolOf = (token: string) => KNOWN_TOKENS[token.toLowerCase()]?.symbol ?? "units";
