import assert from "node:assert/strict";
import test from "node:test";

import { numberFormat, roundHalfExpand } from "../src/number-format";

test("halves round away from zero", () => {
  assert.equal(roundHalfExpand(2.25, 1), 2.3);
  assert.equal(roundHalfExpand(2.35, 1), 2.4);
  assert.equal(roundHalfExpand(-2.25, 1), -2.3);
  assert.equal(roundHalfExpand(0.125, 2), 0.13);
  assert.equal(roundHalfExpand(2.5, 0), 3);
});

test("rounds from the shortest decimal form, as the web does", () => {
  assert.equal(roundHalfExpand(1.005, 2), 1.01);
  assert.equal(roundHalfExpand(1.0049, 2), 1);
});

test("very large and very small values keep their size", () => {
  assert.equal(roundHalfExpand(1e21, 2), 1e21);
  assert.equal(roundHalfExpand(1.5e-7, 3), 0);
  assert.equal(roundHalfExpand(2.5e-7, 7), 3e-7);
});

test("leaves values that are not finite alone", () => {
  assert.equal(roundHalfExpand(Number.NaN, 1), Number.NaN);
  assert.equal(roundHalfExpand(Number.POSITIVE_INFINITY, 1), Number.POSITIVE_INFINITY);
});

test("formats like Intl.NumberFormat with halves rounded up", () => {
  assert.equal(numberFormat("en", { maximumFractionDigits: 1 }).format(2.25), "2.3");
  assert.equal(numberFormat("de", { maximumFractionDigits: 1 }).format(2.25), "2,3");
  assert.equal(numberFormat("en", { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(1.0405), "1.041");
  assert.equal(numberFormat("en", { style: "percent", maximumFractionDigits: 1 }).format(0.12345), "12.3%");
  assert.equal(numberFormat("en", { style: "currency", currency: "USD" }).format(0.125), "$0.13");
  assert.equal(numberFormat("en", { maximumFractionDigits: 1 }).formatToParts(2.25).map((part) => part.value).join(""), "2.3");
});
