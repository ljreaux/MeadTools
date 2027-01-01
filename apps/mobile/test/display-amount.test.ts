import assert from "node:assert/strict";
import test from "node:test";

import { roundAmountText } from "../src/brews/display-amount";

test("long recipe decimals are rounded for display; short ones and words stay as written", () => {
  assert.equal(roundAmountText("0.1171875 gal", "en"), "0.117 gal");
  assert.equal(roundAmountText("Alt: 36.1342 lb", "en"), "Alt: 36.134 lb");
  assert.equal(roundAmountText("4.33 gal", "en"), "4.33 gal");
  assert.equal(roundAmountText("1.5000 L", "en"), "1.5 L");
  assert.equal(roundAmountText("8 lb", "en"), "8 lb");
  assert.equal(roundAmountText("10 units", "en"), "10 units");
  assert.equal(roundAmountText("2.99996 kg", "en"), "3 kg");
});

test("German amounts use a decimal comma, so 12,518 is never read as thousands", () => {
  assert.equal(roundAmountText("Alt: 12.518 lb", "de"), "Alt: 12,518 lb");
  assert.equal(roundAmountText("1.5 gal", "de"), "1,5 gal");
  assert.equal(roundAmountText("2.99996 kg", "de"), "3 kg");
  assert.equal(roundAmountText("8 lb", "de"), "8 lb");
});
