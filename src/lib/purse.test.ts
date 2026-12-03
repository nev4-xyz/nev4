import { test } from "node:test";
import assert from "node:assert/strict";
import { capOf, headroom, hype, limitBits, memoText, memoToBytes32, MarginAboveReward, parseHype, quote, reasonWords, spendOutcome, specHashOf, HOLD_MASK } from "./purse";

test("the order's arithmetic: reward 100, keep 30 -> cap 70; 80 skips, 50 accepts", () => {
  assert.equal(capOf(100n, 30n), 70n);
  assert.deepEqual(quote(100n, 30n, 80n), { cap: 70n, accept: false, marginIfEstimate: 20n });
  assert.deepEqual(quote(100n, 30n, 50n), { cap: 70n, accept: true, marginIfEstimate: 50n });
  assert.equal(quote(100n, 30n, 70n).accept, true);
});

test("margin above reward is refused like the contract", () => {
  assert.throws(() => capOf(10n, 11n), MarginAboveReward);
});

test("limit bits match NevfourCapMath", () => {
  assert.equal(limitBits(70n, 60n, 10n, 0n, 20n), (1 << 6) | (1 << 7));
  assert.equal(limitBits(70n, 0n, 70n, 5n, 6n), 1 << 8);
  assert.equal(limitBits(70n, 0n, 70n, 0n, 0n), 1 << 5);
  assert.equal(limitBits(70n, 0n, 70n, 0n, 70n), 0);
  assert.equal(headroom(70n, 80n), 0n);
});

test("spend outcome: pay, hold or revert", () => {
  assert.equal(spendOutcome(0), "pay");
  assert.equal(spendOutcome(1 << 6), "hold");
  assert.equal(spendOutcome((1 << 6) | (1 << 4)), "hold");
  assert.equal(spendOutcome(1 << 3), "revert");
  assert.equal(spendOutcome((1 << 1) | (1 << 7)), "revert");
  assert.equal(HOLD_MASK, (1 << 4) | (1 << 6) | (1 << 7) | (1 << 8));
  assert.deepEqual(reasonWords(1 << 6), ["it would pass the spending cap"]);
});

test("memo text round trip and hash passthrough", () => {
  const m = memoToBytes32("gpu-hour 3");
  assert.equal(m.length, 66);
  assert.ok(m.startsWith("0x6770752d686f75722033"));
  assert.equal(memoText(m), "gpu-hour 3");
  const h = `0x${"ab".repeat(32)}`;
  assert.equal(memoToBytes32(h), h);
  assert.equal(memoText(h), "0xabababab…ababab");
  assert.equal(memoText(`0x${"0".repeat(64)}`), "");
});

test("HYPE parsing and display", () => {
  assert.equal(parseHype("0.07"), 70_000_000_000_000_000n);
  assert.equal(parseHype("1,000"), 1000n * 10n ** 18n);
  assert.equal(parseHype("-1"), null);
  assert.equal(parseHype("abc"), null);
  assert.equal(hype(70_000_000_000_000_000n), "0.07");
  assert.equal(hype(-12n * 10n ** 18n), "−12");
  assert.equal(hype("1234500000000000000000"), "1,234.5");
});

test("spec hash is keccak256 of the trimmed text", () => {
  assert.equal(specHashOf("  hello "), specHashOf("hello"));
  assert.equal(specHashOf("hello"), "0x1c8aff950685c2ed4bc3174f3472287b56d9517b9c948127319a09a7a36deac8");
});
