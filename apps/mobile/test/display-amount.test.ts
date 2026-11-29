import assert from "node:assert/strict";
import test from "node:test";

import { roundAmountText } from "../src/brews/display-amount";

test("long recipe decimals are rounded for display; short ones and words stay as written", () => {
  assert.equal(roundAmountText("0.1171875 gal"), "0.117 gal");
  assert.equal(roundAmountText("Alt: 36.1342 lb"), "Alt: 36.134 lb");
  assert.equal(roundAmountText("4.33 gal"), "4.33 gal");
  assert.equal(roundAmountText("1.5000 L"), "1.5 L");
  assert.equal(roundAmountText("8 lb"), "8 lb");
  assert.equal(roundAmountText("10 units"), "10 units");
  assert.equal(roundAmountText("2.99996 kg"), "3 kg");
});
