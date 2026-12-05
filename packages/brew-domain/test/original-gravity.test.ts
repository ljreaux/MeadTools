import assert from "node:assert/strict";
import test from "node:test";

import { entryPayload } from "../src/entry-payload";
import { checkOriginalGravity, originalGravityEntries, originalGravitySuggestion } from "../src/original-gravity";

const recipe = (overrides: {
  suggested?: number | null;
  source?: "actualized_recipe" | "recipe" | null;
  ogPrimary?: number;
  fg?: string | number;
}) => ({
  recipeData: overrides.fg === undefined ? null : ({ fg: overrides.fg } as never),
  derived: overrides.ogPrimary === undefined ? null : ({ gravity: { ogPrimary: overrides.ogPrimary } } as never),
  actual: {
    suggestedOriginalGravity: overrides.suggested ?? null,
    suggestedOriginalGravitySource: overrides.source ?? null
  }
});

test("the suggestion prefers logged ingredients, then the recipe OG", () => {
  assert.deepEqual(originalGravitySuggestion(recipe({ suggested: 1.098, source: "actualized_recipe", ogPrimary: 1.1, fg: "1.012" })), {
    suggestedOg: 1.098,
    suggestedOgSource: "actualized_recipe",
    estimatedFg: 1.012
  });
  assert.deepEqual(originalGravitySuggestion(recipe({ ogPrimary: 1.1, fg: 1.01 })), {
    suggestedOg: 1.1,
    suggestedOgSource: "recipe",
    estimatedFg: 1.01
  });
  // No recipe, or values that are not gravities.
  assert.deepEqual(originalGravitySuggestion(recipe({})), { suggestedOg: null, suggestedOgSource: "recipe", estimatedFg: null });
  assert.deepEqual(originalGravitySuggestion(recipe({ ogPrimary: 1, fg: "" })), {
    suggestedOg: null,
    suggestedOgSource: "recipe",
    estimatedFg: null
  });
});

test("an OG needs a fermentable gravity above 1", () => {
  assert.deepEqual(checkOriginalGravity({ og: 1.1, fg: 1.012, suggestedOg: 1.1 }), {
    fermentableSg: 1 + (1.1 - 1.012),
    differsFromSuggested: false,
    valid: true
  });
  assert.equal(checkOriginalGravity({ og: 1.1, fg: 1.012, suggestedOg: 1.0996 }).differsFromSuggested, false);
  assert.equal(checkOriginalGravity({ og: 1.1, fg: 1.012, suggestedOg: 1.099 }).differsFromSuggested, true);
  assert.equal(checkOriginalGravity({ og: 1.1, fg: 1.012, suggestedOg: null }).differsFromSuggested, false);
  assert.equal(checkOriginalGravity({ og: 1, fg: 0.99, suggestedOg: null }).valid, false);
  assert.equal(checkOriginalGravity({ og: 1.05, fg: 1.06, suggestedOg: null }).valid, false);
  assert.equal(checkOriginalGravity({ og: 1.05, fg: 0, suggestedOg: null }).valid, false);
  assert.equal(checkOriginalGravity({ og: Number.NaN, fg: 1, suggestedOg: null }).fermentableSg, null);
});

test("an OG saves the reading and a hidden nutrient basis, exactly as the web did", () => {
  const datetime = "2026-11-24T12:00:00.000Z";
  const display = { enteredValue: 24, enteredUnit: "BRIX" as const, convertedGravity: 1.101, refractometerCorrectionApplied: false };
  const input = {
    chosenOg: 1.101,
    suggestedOg: 1.1,
    suggestedOgSource: "recipe" as const,
    estimatedFg: 1.012,
    display,
    note: "Pitched warm",
    datetime
  };
  const fermentableSg = 1 + (1.101 - 1.012);
  // The web's Log OG save, before it moved to the shared builder.
  const before = [
    entryPayload.gravity(input.chosenOg, input.note, { readingRole: "OG", source: "measured", datetime, display }),
    entryPayload.gravity(fermentableSg, null, {
      readingRole: "GENERAL",
      source: "nutrient_basis",
      hidden: true,
      datetime,
      nutrientBasis: {
        chosenOg: 1.101,
        suggestedOg: 1.1,
        suggestedOgSource: "recipe",
        estimatedFg: 1.012,
        fermentableSg,
        warningAcknowledged: true
      }
    })
  ];
  assert.deepEqual(originalGravityEntries(input), before);

  // Accepting the suggestion: nothing to acknowledge, and no note.
  const [og, basis] = originalGravityEntries({ ...input, chosenOg: 1.1, note: undefined });
  assert.equal(og.note, null);
  assert.equal(og.data?.source, "measured");
  assert.equal(basis.data?.nutrientBasis?.warningAcknowledged, false);
});
