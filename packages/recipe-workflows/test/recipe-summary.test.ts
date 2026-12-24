import assert from "node:assert/strict";
import test from "node:test";

import type { RecipeDerivedState } from "@meadtools/core/derived";
import type { RecipeDataV2 } from "@meadtools/schemas";

import { summarizeDerivedRecipe, summarizeRecipe } from "../src/recipe-summary";

function derived(overrides: Partial<RecipeDerivedState>): RecipeDerivedState {
  return {
    primaryVolumeL: 20,
    ogPrimary: 1.1,
    abv: 13.5,
    bottlingVolume: 5,
    backsweetenedFg: 1.012,
    volumeUnit: "gal",
    ...overrides
  } as RecipeDerivedState;
}

const data = (fg: string) => ({ fg }) as RecipeDataV2;

test("summarizes a complete recipe", () => {
  assert.deepEqual(summarizeDerivedRecipe(data("0.998"), derived({})), {
    og: 1.1,
    fg: 0.998,
    finishedGravity: 1.012,
    abv: 13.5,
    bottlingVolume: 5,
    volumeUnit: "gal"
  });
});

test("leaves estimates out until the recipe has the data for them", () => {
  const noVolume = summarizeDerivedRecipe(data("0.998"), derived({ primaryVolumeL: 0, bottlingVolume: 0 }));
  assert.equal(noVolume.og, null);
  assert.equal(noVolume.abv, null);
  assert.equal(noVolume.finishedGravity, null);
  assert.equal(noVolume.bottlingVolume, null);
  assert.equal(noVolume.fg, 0.998);

  const noFg = summarizeDerivedRecipe(data(""), derived({}));
  assert.equal(noFg.fg, null);
  assert.equal(noFg.abv, null);
  assert.equal(noFg.finishedGravity, null);
  assert.equal(noFg.og, 1.1);
});

test("a missing recipe has no summary", () => {
  assert.equal(summarizeRecipe(null), null);
  assert.equal(summarizeRecipe(undefined), null);
});
