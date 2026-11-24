import assert from "node:assert/strict";
import test from "node:test";

import { buildBrewRecipeStageData, type BrewStageEntryInput } from "../src/recipe-stage";
import { buildStageContext, type StageRecipe } from "../src/stage-context";

let nextId = 0;
function entry(type: string, datetime: string, fields: Partial<BrewStageEntryInput> = {}): BrewStageEntryInput {
  nextId += 1;
  return { id: `entry-${nextId}`, type, datetime, title: null, note: null, gravity: null, data: null, ...fields };
}

function addition(datetime: string, data: Record<string, unknown>) {
  return entry("ADDITION", datetime, { data: { amount: 1, unit: "g", ...data } });
}

function gravity(datetime: string, value: number, data: Record<string, unknown> = {}) {
  return entry("GRAVITY", datetime, { gravity: value, data });
}

/** Recipe stage data with planned lines, built from real entries. */
function recipe(
  entries: BrewStageEntryInput[],
  planned: {
    primary?: string[];
    secondary?: string[];
    additives?: string[];
    nutrientAdditions?: number;
    remainingNutrientGrams?: number;
    fg?: string;
  } = {}
): StageRecipe {
  const data = buildBrewRecipeStageData({ recipeSnapshot: null, currentVolumeLiters: null, latestGravity: null, entries });
  const line = (lineId: string) => ({ lineId, name: `Line ${lineId}` });
  return {
    ...data.planned,
    primaryIngredients: (planned.primary ?? []).map(line) as StageRecipe["primaryIngredients"],
    secondaryIngredients: (planned.secondary ?? []).map(line) as StageRecipe["secondaryIngredients"],
    additives: (planned.additives ?? []).map(line) as StageRecipe["additives"],
    nutrientPlan:
      planned.nutrientAdditions === undefined
        ? null
        : ({ derived: { numberOfAdditions: planned.nutrientAdditions } } as StageRecipe["nutrientPlan"]),
    actual: {
      ...data.actual,
      remainingNutrientGrams: { fermO: planned.remainingNutrientGrams ?? 0, fermK: 0, dap: 0, other: 0 }
    },
    recipeData: planned.fg === undefined ? null : ({ fg: planned.fg } as StageRecipe["recipeData"])
  };
}

test("an empty brew meets nothing and misses no recipe items", () => {
  const context = buildStageContext({ hasRecipeLinked: false, recipe: recipe([]), entries: [], currentVolumeLiters: null });
  assert.deepEqual(context, {
    hasRecipeLinked: false,
    hasOriginalGravity: false,
    hasFinalGravity: false,
    hasYeastAddition: false,
    hasCurrentVolume: false,
    hasPackagingEntry: false,
    hasPackagedVolume: false,
    missingPrimaryIngredients: false,
    missingSecondaryIngredients: false,
    missingAdditives: false,
    missingPlannedNutrients: false,
    finalGravityOutsideEstimate: false,
    needsSecondaryFollowupReadings: false
  });
});

test("OG, measured FG, yeast and volume are read from the brew's entries", () => {
  const entries = [
    gravity("2026-11-01T10:00:00.000Z", 1.1, { readingRole: "OG" }),
    gravity("2026-11-20T10:00:00.000Z", 1.004, { readingRole: "FG", source: "measured" }),
    addition("2026-11-01T11:00:00.000Z", { name: "EC-1118", kind: "YEAST" })
  ];
  const context = buildStageContext({ hasRecipeLinked: true, recipe: recipe(entries), entries, currentVolumeLiters: 19 });
  assert.equal(context.hasOriginalGravity, true);
  assert.equal(context.hasFinalGravity, true);
  assert.equal(context.hasYeastAddition, true);
  assert.equal(context.hasCurrentVolume, true);
  // A current volume also counts as the packaged volume.
  assert.equal(context.hasPackagedVolume, true);

  const estimated = [gravity("2026-11-20T10:00:00.000Z", 1.004, { readingRole: "FG", source: "estimated" })];
  assert.equal(
    buildStageContext({ hasRecipeLinked: true, recipe: recipe(estimated), entries: estimated, currentVolumeLiters: 0 })
      .hasFinalGravity,
    false
  );
});

test("planned recipe items count as missing until logged, only with a linked recipe", () => {
  const entries = [
    addition("2026-11-01T10:00:00.000Z", { name: "Honey", recipeIngredientId: "1" }),
    addition("2026-11-01T10:00:00.000Z", { name: "Tannin", recipeAdditiveId: "a1" })
  ];
  const planned = { primary: ["1", "2"], secondary: ["3"], additives: ["a1"] };
  const linked = buildStageContext({ hasRecipeLinked: true, recipe: recipe(entries, planned), entries, currentVolumeLiters: null });
  assert.equal(linked.missingPrimaryIngredients, true);
  assert.equal(linked.missingSecondaryIngredients, true);
  assert.equal(linked.missingAdditives, false);

  const unlinked = buildStageContext({ hasRecipeLinked: false, recipe: recipe(entries, planned), entries, currentVolumeLiters: null });
  assert.equal(unlinked.missingPrimaryIngredients, false);
  assert.equal(unlinked.missingSecondaryIngredients, false);

  const unnamed = recipe(entries, { primary: ["1"] });
  unnamed.primaryIngredients = [...unnamed.primaryIngredients, { lineId: "9", name: "  " } as never];
  assert.equal(
    buildStageContext({ hasRecipeLinked: true, recipe: unnamed, entries, currentVolumeLiters: null }).missingPrimaryIngredients,
    false
  );
});

test("planned nutrients are missing while any remains to add", () => {
  const context = (nutrientAdditions: number, remaining: number) =>
    buildStageContext({
      hasRecipeLinked: true,
      recipe: recipe([], { nutrientAdditions, remainingNutrientGrams: remaining }),
      entries: [],
      currentVolumeLiters: null
    }).missingPlannedNutrients;
  assert.equal(context(3, 2.5), true);
  assert.equal(context(3, 0.01), false);
  assert.equal(context(0, 2.5), false);
});

test("FG more than 0.005 from the recipe estimate is flagged", () => {
  const context = (fg: number, estimate: string) => {
    const entries = [gravity("2026-11-20T10:00:00.000Z", fg, { readingRole: "FG" })];
    return buildStageContext({
      hasRecipeLinked: true,
      recipe: recipe(entries, { fg: estimate }),
      entries,
      currentVolumeLiters: null
    }).finalGravityOutsideEstimate;
  };
  assert.equal(context(1.012, "1.000"), true);
  assert.equal(context(1.004, "1.000"), false);
  // German decimal commas parse like the web.
  assert.equal(context(1.012, "1,000"), true);
  assert.equal(context(1.012, ""), false);
});

test("secondary additions need a later gravity and volume reading", () => {
  const added = addition("2026-11-10T10:00:00.000Z", { name: "Cherries", recipeIngredientId: "3" });
  const context = (entries: BrewStageEntryInput[]) =>
    buildStageContext({
      hasRecipeLinked: true,
      recipe: recipe(entries, { secondary: ["3"] }),
      entries,
      currentVolumeLiters: 19
    }).needsSecondaryFollowupReadings;

  assert.equal(context([]), false);
  assert.equal(context([added]), true);
  assert.equal(context([added, gravity("2026-11-12T10:00:00.000Z", 1.01)]), true);
  assert.equal(
    context([
      added,
      gravity("2026-11-12T10:00:00.000Z", 1.01),
      entry("VOLUME", "2026-11-12T10:00:00.000Z", { data: { liters: 18 } })
    ]),
    false
  );
  // Readings from before the addition do not count.
  assert.equal(
    context([
      gravity("2026-11-09T10:00:00.000Z", 1.01),
      entry("VOLUME", "2026-11-09T10:00:00.000Z", { data: { liters: 18 } }),
      added
    ]),
    true
  );
});

test("the server's hidden gravity rows are not follow-up readings", () => {
  const added = addition("2026-11-10T10:00:00.000Z", { name: "Cherries", recipeIngredientId: "3" });
  const volume = entry("VOLUME", "2026-11-12T10:00:00.000Z", { data: { liters: 18 } });
  const context = (entries: BrewStageEntryInput[]) =>
    buildStageContext({
      hasRecipeLinked: true,
      recipe: recipe(entries, { secondary: ["3"] }),
      entries,
      currentVolumeLiters: 18
    }).needsSecondaryFollowupReadings;

  // Logging a volume makes the server add a hidden ABV estimate row; it does not
  // stand in for the gravity reading.
  const abvEstimate = gravity("2026-11-12T10:00:01.000Z", 1.01, { source: "abv_estimate", hidden: true });
  assert.equal(context([added, volume, abvEstimate]), true);
  assert.equal(context([added, volume, gravity("2026-11-12T10:00:01.000Z", 1.01, { source: "nutrient_basis" })]), true);
  assert.equal(context([added, volume, gravity("2026-11-12T10:00:01.000Z", 1.01, { hidden: true })]), true);
  assert.equal(context([added, volume, abvEstimate, gravity("2026-11-13T10:00:00.000Z", 1.008)]), false);
  // A hidden volume row does not count either.
  const hiddenVolume = entry("VOLUME", "2026-11-13T10:00:00.000Z", { data: { liters: 18, hidden: true } });
  assert.equal(context([added, gravity("2026-11-13T10:00:00.000Z", 1.008), hiddenVolume]), true);
});

test("packaging counts once recorded, with its volume or a current volume", () => {
  const packaging = (liters?: number) => [
    entry("PACKAGING", "2026-12-01T10:00:00.000Z", { data: liters === undefined ? {} : { packagedVolumeLiters: liters } })
  ];
  const context = (entries: BrewStageEntryInput[], currentVolumeLiters: number | null) =>
    buildStageContext({ hasRecipeLinked: true, recipe: recipe(entries), entries, currentVolumeLiters });

  assert.equal(context(packaging(18), null).hasPackagingEntry, true);
  assert.equal(context(packaging(18), null).hasPackagedVolume, true);
  assert.equal(context(packaging(), null).hasPackagedVolume, false);
  assert.equal(context(packaging(), 18).hasPackagedVolume, true);
});
