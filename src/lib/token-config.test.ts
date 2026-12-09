import { test } from "node:test";
import assert from "node:assert/strict";
import { BRAND, LAUNCHPAD, TOKEN, buyUrl, chartUrl, isAddress } from "../config/brand";

test("the published CA is a checksummed-format address and the token reads as live", () => {
  assert.ok(isAddress(BRAND.ca));
  assert.equal(TOKEN.isLive, true);
  assert.equal(TOKEN.explorerUrl, `https://elysium.kinetiq.xyz/token/${BRAND.ca}`);
});

test("no launchpad link is shown while the owner has not named one", () => {
  if (LAUNCHPAD.name) return;
  assert.equal(buyUrl(), null);
  assert.ok(chartUrl(BRAND.ca)?.startsWith("https://www.dextools.io/app/en/elysium/pair-explorer/0x"));
});
