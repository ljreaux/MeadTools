import assert from "node:assert/strict";
import test from "node:test";
import { creditActivityLabelKey } from "../src/chat/credit-activity";

test("credit activity distinguishes Premium allocations from other grants", () => {
  assert.equal(creditActivityLabelKey({ kind: "grant", grantSource: "premium" }), "credits.activityPremiumGrant");
  for (const grantSource of ["beta", null, undefined] as const) {
    assert.equal(creditActivityLabelKey({ kind: "grant", grantSource }), "credits.activityGrant");
  }
  for (const [kind, label] of [["usage", "Usage"], ["purchase", "Purchase"], ["refund", "Refund"], ["adjustment", "Adjustment"]] as const) {
    assert.equal(creditActivityLabelKey({ kind }), `credits.activity${label}`);
  }
});
