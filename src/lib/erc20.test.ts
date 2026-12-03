import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeFunctionData, encodeFunctionData } from "viem";
import { ERC20_ABI, erc20FundingPlan } from "./erc20";
import { amountText, FORM_ASSETS, parseAmountText, symbolOf, USDC, ZERO } from "./purse";

const PURSE = "0x00000000000000000000000000000000004e5634";

test("USDC amounts: 6 decimals, never rounded silently", () => {
  assert.equal(parseAmountText("0.07", 6), 70_000n);
  assert.equal(parseAmountText("1,250.5", 6), 1_250_500_000n);
  assert.equal(parseAmountText("0.000001", 6), 1n);
  assert.equal(parseAmountText("0.0000001", 6), null);
  assert.equal(parseAmountText("1.", 6), 1_000_000n);
  assert.equal(parseAmountText("", 6), null);
  assert.equal(parseAmountText("-1", 6), null);
  assert.equal(parseAmountText("1e6", 6), null);
  assert.equal(parseAmountText("0.000000000000000001", 18), 1n);
  assert.equal(parseAmountText("0.0000000000000000001", 18), null);
});

test("form assets: HYPE native with 18 decimals, USDC is the Elysium token with 6", () => {
  assert.equal(FORM_ASSETS.HYPE.token, ZERO);
  assert.equal(FORM_ASSETS.HYPE.decimals, 18);
  assert.equal(FORM_ASSETS.USDC.token, USDC);
  assert.equal(FORM_ASSETS.USDC.decimals, 6);
  assert.equal(symbolOf(USDC.toUpperCase().replace("0X", "0x")), "USDC");
  assert.equal(symbolOf("0x000000000000000000000000000000000000dEaD"), "units");
});

test("USDC display uses 6 decimals and the symbol", () => {
  assert.equal(amountText(USDC, 70_000n), "0.07 USDC");
  assert.equal(amountText(USDC, "1250500000"), "1,250.5 USDC");
  assert.equal(amountText(USDC, -3_000n, true), "−0.003 USDC");
  assert.equal(amountText(USDC, 123_456n, false, 4), "0.1234");
  assert.equal(amountText(ZERO, 70_000_000_000_000_000n), "0.07 HYPE");
});

test("funding plan: approve only when the allowance is short, exact amount, never with a short balance", () => {
  assert.deepEqual(erc20FundingPlan(0n, null, null), { step: "ready" });
  assert.deepEqual(erc20FundingPlan(70_000n, null, 0n), { step: "unknown" });
  assert.deepEqual(erc20FundingPlan(70_000n, 100_000n, null), { step: "unknown" });
  assert.deepEqual(erc20FundingPlan(70_000n, 50_000n, 0n), { step: "short", short: 20_000n });
  assert.deepEqual(erc20FundingPlan(70_000n, 50_000n, 10n ** 30n), { step: "short", short: 20_000n });
  assert.deepEqual(erc20FundingPlan(70_000n, 70_000n, 0n), { step: "approve", approve: 70_000n });
  assert.deepEqual(erc20FundingPlan(70_000n, 100_000n, 69_999n), { step: "approve", approve: 70_000n });
  assert.deepEqual(erc20FundingPlan(70_000n, 100_000n, 70_000n), { step: "ready" });
});

test("approve calldata targets the purse with the exact amount", () => {
  const data = encodeFunctionData({ abi: ERC20_ABI, functionName: "approve", args: [PURSE, 70_000n] });
  assert.ok(data.startsWith("0x095ea7b3"));
  const d = decodeFunctionData({ abi: ERC20_ABI, data });
  assert.equal(d.functionName, "approve");
  assert.equal((d.args[0] as string).toLowerCase(), PURSE);
  assert.equal(d.args[1], 70_000n);
});
