import assert from "node:assert/strict";
import test from "node:test";
import { blendValues } from "../src/blend";
import { parseNumber } from "../src/numeric";
import {
  calculateBlend,
  calculateHoneyAndWaterL,
  convertAdditiveAmount,
  dosageToAmount,
  isEffectivelyEmptyNumericInput,
  listedRecipeGravities,
  normalizeAdditiveUnit,
  normalizeIngredientLine,
  shouldConvertAdditiveAmount,
  VOLUME_TO_L,
} from "../src/recipe";

test("numeric parsing preserves supported decimal separators", () => {
  assert.equal(parseNumber("1,25"), 1.25);
  assert.equal(parseNumber("1٫25"), 1.25);
  assert.equal(parseNumber(1.25), 1.25);
  assert.ok(Number.isNaN(parseNumber("")));
});

test("blendValues preserves weighted blending and empty behavior", () => {
  assert.deepEqual(
    blendValues([
      [1, 3],
      [1.1, 1],
    ]),
    { blendedValue: 1.025, totalVolume: 4 },
  );
  assert.deepEqual(blendValues([]), { blendedValue: 0, totalVolume: 0 });
  assert.deepEqual(calculateBlend([]), { sg: 1, volumeL: 0 });
});

test("ingredient normalization uses kilograms and liters", () => {
  const normalized = normalizeIngredientLine({
    lineId: "ingredient",
    secondary: false,
    category: "sugar",
    brix: "79,6",
    amounts: {
      weight: { value: "2.2046226218", unit: "lb" },
      volume: { value: "1", unit: "gal" },
    },
  });

  assert.equal(normalized.brix, 79.6);
  assert.equal(normalized.weightKg, 0.9999999999778757);
  assert.equal(normalized.volumeL, VOLUME_TO_L.gal);
});

test("honey and water targeting preserves volume", () => {
  const result = calculateHoneyAndWaterL(1.1, 5);

  assert.ok(Math.abs(result.honeyL + result.waterL - 5) < 1e-12);
  assert.throws(() => calculateHoneyAndWaterL(0.9, 5));
  assert.throws(() => calculateHoneyAndWaterL(2, 5));
});

test("additive conversions preserve dimension and formatting rules", () => {
  assert.equal(
    convertAdditiveAmount({
      amountStr: "1",
      fromUnit: "kg",
      toUnit: "g",
    }),
    "1000.000",
  );
  assert.equal(
    convertAdditiveAmount({
      amountStr: "1",
      fromUnit: "g",
      toUnit: "ml",
    }),
    "1",
  );
  assert.equal(
    dosageToAmount({ dosage: 2, totalVolumeL: 3.785411784 }),
    "2.000",
  );
  assert.equal(
    shouldConvertAdditiveAmount({
      amountStr: "1",
      fromUnit: "g",
      toUnit: "kg",
      amountTouched: false,
      amountDim: "weight",
    }),
    true,
  );
});

test("additive unit normalization uses only recipe-builder unit values", () => {
  assert.equal(normalizeAdditiveUnit("whole bean"), "units");
  assert.equal(normalizeAdditiveUnit("bean"), "units");
  assert.equal(normalizeAdditiveUnit("Fluid Ounces"), "fl_oz");
  assert.equal(normalizeAdditiveUnit("pounds"), "lbs");
  assert.equal(normalizeAdditiveUnit("unrecognized measure"), undefined);
});

test("empty numeric input detection accepts localized zero placeholders", () => {
  assert.equal(isEffectivelyEmptyNumericInput(""), true);
  assert.equal(isEffectivelyEmptyNumericInput("00,000"), true);
  assert.equal(isEffectivelyEmptyNumericInput("0٫0"), true);
  assert.equal(isEffectivelyEmptyNumericInput("0.1"), false);
});

test("listedRecipeGravities reads list OG and FG like the public recipe list", () => {
  const close = (actual: number | null, expected: number) => {
    assert.notEqual(actual, null);
    assert.ok(Math.abs((actual as number) - expected) < 1e-9, `${actual} ≈ ${expected}`);
  };
  const v2 = listedRecipeGravities({ dataV2: { fg: "0.996", nutrients: { inputs: { sg: "1.104" } } } });
  close(v2.og, 1.1);
  close(v2.fg, 0.996);
  // Comma decimals are read like the calculators read them.
  close(listedRecipeGravities({ dataV2: { fg: "1,010", nutrients: { inputs: { sg: "1,090" } } } }).og, 1.1);
  assert.deepEqual(listedRecipeGravities({ dataV2: { fg: "", nutrients: { inputs: { sg: "1.1" } } } }), { og: null, fg: null });
  const noNutrients = listedRecipeGravities({ dataV2: { fg: "1.000" } });
  assert.equal(noNutrients.og, null);
  close(noNutrients.fg, 1);
  // dataV2 wins over legacy text.
  assert.equal(listedRecipeGravities({ dataV2: { fg: "x" }, recipeData: '{"OG":"1.1","FG":"1.0"}' }).fg, null);

  const legacy = listedRecipeGravities({ dataV2: null, recipeData: '{"OG":"1.120","FG":1.02}' });
  close(legacy.og, 1.12);
  close(legacy.fg, 1.02);
  assert.deepEqual(listedRecipeGravities({ recipeData: '{"OG":null}' }), { og: null, fg: null });
  assert.deepEqual(listedRecipeGravities({ recipeData: "not json" }), { og: null, fg: null });
  assert.deepEqual(listedRecipeGravities({ recipeData: "" }), { og: null, fg: null });
  assert.deepEqual(listedRecipeGravities({}), { og: null, fg: null });
});
