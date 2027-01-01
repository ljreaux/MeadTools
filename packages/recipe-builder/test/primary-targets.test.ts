import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  createBlankIngredientLine,
  currentPrimaryRatios,
  normalizeRatios,
  primaryOgBounds,
  primaryTargetLines,
  sumRatios,
  type IngredientLine
} from "../src/index";

let n = 0;
const line = (patch: Parameters<typeof createBlankIngredientLine>[2]): IngredientLine =>
  createBlankIngredientLine(() => `line-${++n}`, { weight: "lb", volume: "gal" }, patch);

const water = line({ lineId: "water", name: "Water", category: "water", brix: "0", amounts: { volume: { value: "4", unit: "gal" } } });
const honey = line({ lineId: "honey", name: "Honey", category: "sugar", brix: "79.6", amounts: { volume: { value: "0.75", unit: "gal" } } });
const cherry = line({ lineId: "cherry", name: "Cherry", category: "fruit", brix: "16", amounts: { volume: { value: "1", unit: "gal" } } });
const backsweet = line({ lineId: "back", name: "Honey", category: "sugar", brix: "79.6", secondary: true, amounts: { volume: { value: "0.1", unit: "gal" } } });

describe("primary targets", () => {
  it("rescales only primary lines that are not water", () => {
    assert.deepEqual(primaryTargetLines([water, honey, cherry, backsweet]).map((l) => l.lineId), ["honey", "cherry"]);
  });

  it("splits by sugar contribution", () => {
    const ratios = currentPrimaryRatios([water, honey, cherry, backsweet]);
    assert.deepEqual(ratios.map((r) => r.lineId), ["honey", "cherry"]);
    assert.equal(Math.round(sumRatios(ratios)), 100);
    assert.ok(Number(ratios[0]!.pct) > Number(ratios[1]!.pct));
  });

  it("falls back to an equal split and keeps lines without sugar at 0%", () => {
    const empty = line({ lineId: "empty", name: "", category: "sugar", brix: "79.6" });
    assert.deepEqual(currentPrimaryRatios([empty, { ...cherry, amounts: { ...cherry.amounts, volume: { value: "0", unit: "gal" } } }]), [
      { lineId: "empty", name: "", pct: "50" },
      { lineId: "cherry", name: "Cherry", pct: "50" }
    ]);
    assert.deepEqual(currentPrimaryRatios([honey, empty]).map((r) => [r.lineId, r.pct]), [["honey", "100"], ["empty", "0"]]);
  });

  it("normalizes to 100 with drift on the last line", () => {
    const ratios = normalizeRatios([
      { lineId: "a", name: "A", pct: "1" },
      { lineId: "b", name: "B", pct: "1" },
      { lineId: "c", name: "C", pct: "1" }
    ]);
    assert.deepEqual(ratios.map((r) => r.pct), ["33.33", "33.33", "33.34"]);
    const zero = [{ lineId: "a", name: "A", pct: "0" }];
    assert.equal(normalizeRatios(zero), zero);
  });

  it("finds the highest OG the ratios can reach", () => {
    const bounds = primaryOgBounds([honey], [{ lineId: "honey", name: "Honey", pct: "100" }]);
    assert.equal(bounds.reason, null);
    assert.ok(bounds.maxOg > 1.3 && bounds.maxOg < 1.45);

    assert.equal(primaryOgBounds([honey], []).reason, "no-ratios");
    const sugarless = line({ lineId: "zero", name: "Zero", category: "sugar", brix: "-1" });
    assert.deepEqual(primaryOgBounds([sugarless], [{ lineId: "zero", name: "Zero", pct: "100" }]), {
      minOg: 1,
      maxOg: 1,
      reason: "non-fermentable"
    });
    assert.equal(primaryOgBounds([honey], [{ lineId: "missing", name: "", pct: "100" }]).reason, "bad-sg");
  });
});
