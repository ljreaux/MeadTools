import assert from "node:assert/strict";
import test from "node:test";

import { buildBrewRecipeStageData, type BrewStageEntryInput } from "../src/recipe-stage";
import type { RecipeData } from "../src/recipe-snapshot";
import { plannedStageSummary, primaryStageState } from "../src/stage-panels";

const line = (lineId: string, name: string, weight: string, volume: string, secondary = false) => ({
  lineId,
  name,
  ref: { kind: "custom" as const },
  category: name === "Water" ? "water" : "sugar",
  brix: name === "Water" ? "0" : "79.6",
  secondary,
  amounts: {
    weight: { value: weight, unit: "lb" as const },
    volume: { value: volume, unit: "gal" as const },
    basis: name === "Water" ? ("volume" as const) : ("weight" as const)
  }
});

const recipe: RecipeData = {
  version: 2,
  unitDefaults: { weight: "lb", volume: "gal" },
  ingredients: [
    line("water", "Water", "41.7", "5"),
    line("honey", "Honey", "15", "1.27"),
    line("blank", "  ", "1", "1"),
    line("fruit", "Raspberry", "3", "0.35", true)
  ],
  fg: "1.010",
  additives: [{ lineId: "tannin", name: "Tannin", amount: "2", unit: "g", amountTouched: true, amountDim: "weight" }],
  stabilizers: { adding: true, takingPh: false, phReading: "3.6", type: "kmeta" },
  notes: { primary: [{ lineId: "stir", content: ["Stir daily", ""] }], secondary: [] },
  lossAdjustment: { enabled: true, mode: "manual", percentage: 10 },
  nutrients: {
    version: 2,
    inputs: {
      volume: "5",
      volumeUnits: "gal",
      sg: "1.1",
      offsetPpm: "0",
      numberOfAdditions: "2",
      goFermType: "Go-Ferm",
      yeastAmountG: "10",
      yeastAmountTouched: true
    },
    selected: {
      yeastBrand: "Lalvin",
      yeastStrain: "71B",
      yeastId: 3,
      nitrogenRequirement: "Low",
      schedule: "tosna",
      selectedNutrients: { fermO: true, fermK: false, dap: false, other: false }
    },
    settings: {
      yanContribution: { fermO: "40", fermK: "100", dap: "210", other: "0" },
      maxGpl: { fermO: "2.5", fermK: "0", dap: "0", other: "0" },
      maxGplTouched: false,
      other: { name: "", usesOrganicMultiplier: false }
    },
    adjustments: { adjustAllowed: false, providedYanPpm: { fermO: "0", fermK: "0", dap: "0", other: "0" } }
  }
};

let nextId = 0;
const entry = (type: string, data: Record<string, unknown>, gravity: number | null = null): BrewStageEntryInput => {
  nextId += 1;
  return {
    id: `entry-${nextId}`,
    type,
    datetime: new Date(Date.UTC(2026, 10, 1, 0, nextId)).toISOString(),
    title: null,
    note: null,
    gravity,
    data
  };
};

function stage(entries: BrewStageEntryInput[], currentVolumeLiters: number | null = null) {
  const data = buildBrewRecipeStageData({
    recipeSnapshot: { dataV2: recipe },
    currentVolumeLiters,
    latestGravity: null,
    entries
  });
  return { flat: { ...data.planned, actual: data.actual, derived: data.derived, recipeData: data.recipeData, snapshot: data.snapshot } };
}

test("the planned summary lists named recipe lines and the prep plan", () => {
  const { flat } = stage([]);
  const summary = plannedStageSummary(flat, true);
  assert.equal(summary.hasRecipe, true);
  assert.deepEqual(
    summary.primaryList.map((item) => [item.name, item.primary, item.secondary]),
    [["Water", "5 gal", "41.7 lb"], ["Honey", "15 lb", "1.27 gal"]]
  );
  assert.deepEqual(summary.secondaryList.map((item) => item.name), ["Raspberry"]);
  assert.deepEqual(summary.additiveList.map((item) => [item.name, item.amount]), [["Tannin", "2 g"]]);
  assert.equal(summary.yeast?.name, "Lalvin 71B");
  assert.equal(summary.yeast?.plannedAmountG, 10);
  assert.ok((summary.yeast?.goFermGrams ?? 0) > 0);
  assert.equal(summary.nutrients?.numberOfAdditions, 2);
  assert.deepEqual(summary.nutrients?.totals.map((row) => row.label), ["Fermaid O"]);
  assert.equal(summary.stabilizers?.type, "kmeta");
  assert.equal(summary.stabilizers?.phReading, null);
  // Without a linked recipe the panel asks to link one.
  assert.equal(plannedStageSummary(flat, false).hasRecipe, false);
});

test("primary works through pitch, nutrients, FG and transfer in order", () => {
  const og = entry("GRAVITY", { readingRole: "OG", source: "measured" }, 1.1);
  const basis = entry(
    "GRAVITY",
    {
      readingRole: "GENERAL",
      source: "nutrient_basis",
      hidden: true,
      nutrientBasis: { chosenOg: 1.1, suggestedOg: 1.1, suggestedOgSource: "recipe", estimatedFg: 1.01, fermentableSg: 1.09, warningAcknowledged: false }
    },
    1.09
  );
  const yeast = entry("ADDITION", { kind: "YEAST", source: "recipe_yeast", name: "Lalvin 71B", amount: 2, unit: "units", meta: { packetWeightG: 5 } });
  const goFerm = entry("ADDITION", { kind: "NUTRIENT", source: "recipe_go_ferm", name: "Go-Ferm", amount: 12.5, unit: "g", meta: { goFerm: true, goFermUsed: true, actualWaterAmount: 250 } });

  let state = primaryStageState(stage([]).flat, null);
  assert.deepEqual([state.focus, state.nutrientBlock], ["pitch", "needOg"]);
  assert.equal(state.nutrients.length, 2);
  assert.equal(state.nextNutrient?.index, 1);

  state = primaryStageState(stage([og, basis]).flat, null);
  assert.deepEqual([state.focus, state.nutrientBlock, state.hasLoggedOg], ["pitch", "needYeast", true]);

  state = primaryStageState(stage([og, basis, yeast]).flat, null);
  assert.deepEqual([state.focus, state.nutrientBlock], ["pitch", "needGoFerm"]);
  // The Go-Ferm to log follows the actual pitch (2 packets × 5 g = 10 g).
  assert.equal(state.goFerm?.amount, 12.5);
  assert.deepEqual(state.yeast.amount, { value: 2, unit: "units" });

  state = primaryStageState(stage([og, basis, yeast, goFerm]).flat, null);
  assert.deepEqual([state.focus, state.nutrientBlock, state.goFerm?.loggedWaterMl], ["nutrients", null, 250]);

  const nutrients = state.nutrients.map((row) =>
    entry("ADDITION", {
      kind: "NUTRIENT",
      source: "recipe_nutrient",
      name: `Nutrient addition ${row.index}`,
      amount: row.total,
      unit: "g",
      meta: { nutrientAdditionIndex: row.index, components: row.components.map((c) => ({ ...c, amount: c.amount + 1 })) }
    })
  );
  state = primaryStageState(stage([og, basis, yeast, goFerm, ...nutrients]).flat, null);
  assert.equal(state.focus, "fg");
  assert.ok(state.nutrients.every((row) => row.isLogged));
  // Logged rows show the amounts that were logged, not the plan.
  assert.equal(state.nutrients[0].components[0].amount, (nutrients[0].data as any).meta.components[0].amount);

  const fg = entry("GRAVITY", { readingRole: "FG", source: "measured" }, 1.02);
  state = primaryStageState(stage([og, basis, yeast, goFerm, ...nutrients, fg]).flat, null);
  assert.deepEqual([state.focus, state.fgOutsideEstimate, state.estimatedFg], ["transfer", true, 1.01]);

  state = primaryStageState(stage([og, basis, yeast, goFerm, ...nutrients, fg]).flat, 18);
  assert.equal(state.focus, "ready");
  assert.ok(state.plannedTransfer && state.plannedTransfer.lossPercentage === 10);
});

test("primary rows show what was logged under the logged name, and notes once added", () => {
  const honey = entry("ADDITION", { kind: "INGREDIENT", source: "recipe_ingredient", recipeIngredientId: "honey", name: "Orange blossom honey", amount: 14, unit: "lb" });
  const tannin = entry("ADDITION", { kind: "OTHER", source: "recipe_additive", recipeAdditiveId: "tannin", name: "Tannin", amount: 2.5, unit: "g" });
  const note = entry("NOTE", { source: "recipe_primary_note", recipeNoteId: "stir" });
  const state = primaryStageState(stage([honey, tannin, note]).flat, null);

  assert.deepEqual(
    state.ingredients.map((row) => [row.id, row.recipeName, row.name, row.isLogged, row.logged?.amount ?? null]),
    [["water", "Water", "Water", false, null], ["honey", "Honey", "Orange blossom honey", true, 14]]
  );
  assert.deepEqual(state.missingIngredients.map((row) => row.name), ["Water"]);
  assert.equal(state.ingredientsDone, 1);
  assert.deepEqual([state.additivesDone, state.additives[0].logged?.amount], [1, 2.5]);
  assert.deepEqual(state.notes.map((row) => [row.text, row.isLogged]), [["Stir daily", true]]);
  assert.equal(state.notesDone, 1);
});
