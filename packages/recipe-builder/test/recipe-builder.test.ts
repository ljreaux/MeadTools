import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyRecipeBuilderAction,
  createRecipeBuilderState,
  recipeDataForSave,
  selectRecipeBuilderView,
  type RecipeBuilderAction,
  type RecipeBuilderDeps,
  type RecipeBuilderState
} from "../src/index";

function makeDeps(): RecipeBuilderDeps {
  let n = 0;
  return { createLineId: () => `line-${++n}` };
}

function setup() {
  const deps = makeDeps();
  const state = createRecipeBuilderState(deps);
  const apply = (s: RecipeBuilderState, ...actions: RecipeBuilderAction[]) =>
    actions.reduce((acc, action) => applyRecipeBuilderAction(acc, action, deps), s);
  return { deps, state, apply };
}

const near = (actual: number, expected: number, tolerance = 1e-3) =>
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `expected ${actual} to be within ${tolerance} of ${expected}`
  );

describe("createRecipeBuilderState", () => {
  it("starts with water and honey in US units, clean", () => {
    const { state } = setup();
    assert.deepEqual(
      state.ingredients.map((l) => [l.lineId, l.name, l.category, l.brix, l.amounts.basis]),
      [
        ["line-1", "Water", "water", "0.00", "volume"],
        ["line-2", "Honey", "sugar", "79.60", "weight"]
      ]
    );
    assert.deepEqual(state.unitDefaults, { weight: "lb", volume: "gal" });
    assert.equal(state.fg, "0.996");
    assert.equal(state.additives.length, 1);
    assert.equal(state.notes.primary.length, 1);
    assert.equal(state.notes.secondary.length, 1);
    assert.equal(state.isDirty, false);
    assert.equal(state.hydratedRecipeData, null);
    assert.deepEqual(state.lossInput, { enabled: false, mode: "estimated", percentage: 0 });
  });
});

describe("ingredient amounts", () => {
  it("derives volume from a typed weight and marks the recipe dirty", () => {
    const { state, apply } = setup();
    const next = apply(state, { type: "ingredient/setWeightValue", lineId: "line-2", value: "3" });
    const honey = next.ingredients[1]!;
    assert.equal(honey.amounts.basis, "weight");
    assert.equal(honey.amounts.weight.value, "3");
    // 3 lb of 79.6 Brix honey is about 0.25 gal.
    assert.equal(honey.amounts.volume.value, "0.254");
    assert.equal(next.isDirty, true);
  });

  it("derives weight from a typed volume", () => {
    const { state, apply } = setup();
    const next = apply(state, { type: "ingredient/setVolumeValue", lineId: "line-1", value: "1" });
    const water = next.ingredients[0]!;
    assert.equal(water.amounts.basis, "volume");
    near(Number(water.amounts.weight.value), 8.345, 0.01);
  });

  it("clears the other side when an amount is emptied", () => {
    const { state, apply } = setup();
    const next = apply(state, { type: "ingredient/setWeightValue", lineId: "line-2", value: "" });
    assert.equal(next.ingredients[1]!.amounts.volume.value, "");
  });

  it("ignores invalid numbers without marking the recipe dirty", () => {
    const { state, apply } = setup();
    assert.equal(apply(state, { type: "ingredient/setWeightValue", lineId: "line-2", value: "abc" }), state);
    assert.equal(apply(state, { type: "ingredient/setBrix", lineId: "line-2", brix: "x" }), state);
    assert.equal(apply(state, { type: "setFg", fg: "1.0.0" }), state);
    assert.equal(apply(state, { type: "stabilizers/setPhReading", phReading: "ph" }), state);
    assert.equal(apply(state, { type: "additive/setAmount", lineId: "line-3", amount: "lots" }), state);
  });

  it("recalculates weight from volume when Brix changes", () => {
    const { state, apply } = setup();
    const next = apply(
      state,
      { type: "ingredient/setVolumeValue", lineId: "line-1", value: "1" },
      { type: "ingredient/setBrix", lineId: "line-1", brix: "20" }
    );
    const line = next.ingredients[0]!;
    assert.equal(line.brix, "20");
    near(Number(line.amounts.weight.value), 8.345 * 1.083, 0.05);
  });

  it("converts weight units, and only swaps units on empty amounts", () => {
    const { state, apply } = setup();
    const converted = apply(
      state,
      { type: "ingredient/setWeightValue", lineId: "line-2", value: "2" },
      { type: "ingredient/setWeightUnit", lineId: "line-2", unit: "kg" }
    );
    assert.equal(converted.ingredients[1]!.amounts.weight.unit, "kg");
    near(Number(converted.ingredients[1]!.amounts.weight.value), 0.907, 0.001);

    const swapped = apply(state, { type: "ingredient/setWeightUnit", lineId: "line-2", unit: "kg" });
    assert.equal(swapped.ingredients[1]!.amounts.weight.value, "0");
    assert.equal(swapped.ingredients[1]!.amounts.weight.unit, "kg");
  });

  it("converts volume units", () => {
    const { state, apply } = setup();
    const next = apply(
      state,
      { type: "ingredient/setVolumeValue", lineId: "line-1", value: "1" },
      { type: "ingredient/setVolumeUnit", lineId: "line-1", unit: "L" }
    );
    near(Number(next.ingredients[0]!.amounts.volume.value), 3.785, 0.001);
  });

  it("selects a catalog ingredient and keeps a custom name custom", () => {
    const { state, apply } = setup();
    const picked = apply(state, {
      type: "ingredient/selectCatalog",
      lineId: "line-2",
      item: { id: 7, name: "Raspberry", sugar_content: "9.5", water_content: "86", category: "fruit" }
    });
    assert.deepEqual(picked.ingredients[1]!.ref, { kind: "catalog", ingredientId: 7 });
    assert.equal(picked.ingredients[1]!.brix, "9.50");
    assert.equal(picked.ingredients[1]!.category, "fruit");

    const renamed = apply(picked, { type: "ingredient/setName", lineId: "line-2", name: "My berries" });
    assert.deepEqual(renamed.ingredients[1]!.ref, { kind: "custom" });
    assert.equal(renamed.ingredients[1]!.category, "fruit");
  });

  it("adds, reorders, flags and removes lines", () => {
    const { state, apply } = setup();
    const added = apply(state, { type: "ingredient/add" });
    const line = added.ingredients[2]!;
    assert.equal(line.name, "Honey");
    assert.equal(line.brix, "79.6");
    assert.equal(line.category, "sugar");

    const secondary = apply(added, { type: "ingredient/setSecondary", lineId: line.lineId, secondary: true });
    assert.equal(secondary.ingredients[2]!.secondary, true);

    const reordered = apply(secondary, {
      type: "ingredient/reorder",
      ingredients: [...secondary.ingredients].reverse()
    });
    assert.equal(reordered.ingredients[0]!.lineId, line.lineId);

    const removed = apply(reordered, { type: "ingredient/remove", lineId: line.lineId });
    assert.equal(removed.ingredients.length, 2);
  });

  it("fills a line so its group reaches the next whole volume unit", () => {
    const { state, apply } = setup();
    const next = apply(
      state,
      { type: "ingredient/setWeightValue", lineId: "line-2", value: "3" },
      { type: "ingredient/setVolumeValue", lineId: "line-1", value: "0.5" },
      { type: "ingredient/fillToNext", lineId: "line-1" }
    );
    near(selectRecipeBuilderView(next).derived.primaryVolume, 1, 1e-3);
    assert.equal(next.ingredients[0]!.amounts.basis, "volume");
  });

  it("does nothing for a line that isn't in the recipe", () => {
    const { state, apply } = setup();
    assert.equal(apply(state, { type: "ingredient/fillToNext", lineId: "missing" }), state);
  });
});

describe("recipe-wide edits", () => {
  it("changes default units only on empty lines", () => {
    const { state, apply } = setup();
    const next = apply(
      state,
      { type: "ingredient/setWeightValue", lineId: "line-2", value: "3" },
      { type: "setUnitDefaults", unitDefaults: { weight: "kg", volume: "L" } }
    );
    assert.deepEqual(next.unitDefaults, { weight: "kg", volume: "L" });
    // Water is empty on both sides: both units follow the new defaults.
    assert.equal(next.ingredients[0]!.amounts.weight.unit, "kg");
    assert.equal(next.ingredients[0]!.amounts.volume.unit, "L");
    // Honey has amounts: its units are kept.
    assert.equal(next.ingredients[1]!.amounts.weight.unit, "lb");
    assert.equal(next.ingredients[1]!.amounts.volume.unit, "gal");
  });

  it("sets water and honey to a target OG and volume", () => {
    const { state, apply } = setup();
    const next = apply(state, { type: "setIngredientsToTarget", og: 1.1, volume: 1 });
    assert.deepEqual(next.ingredients.map((l) => l.name), ["Water", "Honey"]);
    const { derived } = selectRecipeBuilderView(next);
    near(derived.ogPrimary, 1.1, 1e-3);
    near(derived.primaryVolume, 1, 1e-3);
  });

  it("sizes primary fermentables by ratio and fills the rest with water", () => {
    const { state, apply } = setup();
    const withFruit = apply(
      state,
      { type: "ingredient/add" },
      {
        type: "ingredient/selectCatalog",
        lineId: "line-6",
        item: { id: 1, name: "Apple juice", sugar_content: "12", water_content: "88", category: "juice" }
      }
    );
    const next = apply(withFruit, {
      type: "setPrimaryTargetsWithRatios",
      targetOg: 1.12,
      targetVolume: 5,
      ratios: [
        { lineId: "line-2", pct: 80 },
        { lineId: "line-6", pct: 20 }
      ]
    });
    const { derived } = selectRecipeBuilderView(next);
    near(derived.ogPrimary, 1.12, 1e-3);
    near(derived.primaryVolume, 5, 1e-3);
    assert.ok(next.ingredients.every((l) => l.category === "water" || l.amounts.basis === "volume"));
  });

  it("rejects primary targets that would need negative water", () => {
    const { state, apply } = setup();
    assert.equal(
      apply(state, {
        type: "setPrimaryTargetsWithRatios",
        targetOg: 1.5,
        targetVolume: 1,
        ratios: [{ lineId: "line-2", pct: 100 }]
      }),
      state
    );
  });

  it("adds a secondary honey line to reach a backsweetened gravity", () => {
    const { state, apply } = setup();
    const base = apply(state, { type: "setIngredientsToTarget", og: 1.1, volume: 5 });
    const next = apply(base, { type: "adjustSecondaryToTargetBacksweetenedFg", targetSg: 1.01 });
    assert.equal(next.ingredients.length, 3);
    assert.equal(next.ingredients[2]!.secondary, true);
    near(selectRecipeBuilderView(next).derived.backsweetenedFg, 1.01, 1e-3);
  });

  it("scales existing secondary additions to reach a backsweetened gravity", () => {
    const { state, apply } = setup();
    const base = apply(
      state,
      { type: "setIngredientsToTarget", og: 1.1, volume: 5 },
      { type: "adjustSecondaryToTargetBacksweetenedFg", targetSg: 1.01 }
    );
    const next = apply(base, { type: "adjustSecondaryToTargetBacksweetenedFg", targetSg: 1.02 });
    assert.equal(next.ingredients.length, 3);
    near(selectRecipeBuilderView(next).derived.backsweetenedFg, 1.02, 1e-3);
  });

  it("scales ingredients and additives to a new total volume", () => {
    const { state, apply } = setup();
    const base = apply(
      state,
      { type: "setIngredientsToTarget", og: 1.1, volume: 1 },
      { type: "additive/setAmount", lineId: "line-3", amount: "2" }
    );
    const next = apply(base, { type: "scaleRecipe", targetVolume: 3 });
    near(selectRecipeBuilderView(next).derived.totalVolume, 3, 1e-2);
    assert.equal(Number(next.additives[0]!.amount), 6);
    assert.equal(apply(base, { type: "scaleRecipe", targetVolume: 0 }), base);
  });
});

describe("loss adjustment", () => {
  it("switches to manual at the current effective percentage", () => {
    const { state, apply } = setup();
    const withFruit = apply(
      state,
      { type: "ingredient/setVolumeValue", lineId: "line-1", value: "4" },
      {
        type: "ingredient/selectCatalog",
        lineId: "line-2",
        item: { id: 1, name: "Cherry", sugar_content: "15", water_content: "80", category: "fruit" }
      },
      { type: "ingredient/setWeightValue", lineId: "line-2", value: "6" },
      { type: "loss/setEnabled", enabled: true }
    );
    const estimated = selectRecipeBuilderView(withFruit).data.lossAdjustment.percentage;
    assert.ok(estimated > 0);
    const manual = apply(withFruit, { type: "loss/setMode", mode: "manual" });
    assert.deepEqual(manual.lossInput, { enabled: true, mode: "manual", percentage: estimated });
  });

  it("rejects invalid percentages", () => {
    const { state, apply } = setup();
    assert.equal(apply(state, { type: "loss/setManualPercentage", percentage: -5 }), state);
    assert.equal(apply(state, { type: "loss/setSecondaryPercentage", percentage: Number.NaN }), state);
  });

  it("keeps a saved estimate until the ingredients change", () => {
    const { state, apply } = setup();
    const hydrated = apply(state, {
      type: "hydrate",
      data: {
        unitDefaults: state.unitDefaults,
        ingredients: state.ingredients,
        fg: state.fg,
        additives: state.additives,
        notes: state.notes,
        stabilizers: state.stabilizers,
        nutrients: state.nutrients,
        lossAdjustment: { enabled: true, mode: "estimated", percentage: 7 }
      }
    });
    assert.equal(selectRecipeBuilderView(hydrated).data.lossAdjustment.percentage, 7);
    const changed = apply(hydrated, { type: "ingredient/setWeightValue", lineId: "line-2", value: "1" });
    assert.notEqual(selectRecipeBuilderView(changed).data.lossAdjustment.percentage, 7);
  });

  it("enables secondary loss with a percentage", () => {
    const { state, apply } = setup();
    const next = apply(state, { type: "loss/setSecondaryPercentage", percentage: 4 });
    assert.deepEqual(next.lossInput.secondary, { enabled: true, percentage: 4 });
    const off = apply(next, { type: "loss/setSecondaryEnabled", enabled: false });
    assert.deepEqual(off.lossInput.secondary, { enabled: false, percentage: 4 });
  });
});

describe("nutrient fruit offset", () => {
  const withFruit = () => {
    const { state, apply } = setup();
    const next = apply(
      state,
      { type: "ingredient/setVolumeValue", lineId: "line-1", value: "1" },
      {
        type: "ingredient/selectCatalog",
        lineId: "line-2",
        item: { id: 1, name: "Cherry", sugar_content: "15", water_content: "80", category: "fruit" }
      },
      { type: "ingredient/setWeightValue", lineId: "line-2", value: "4" }
    );
    return { state: next, apply };
  };

  it("follows the primary fruit as ingredients change", () => {
    const { state } = withFruit();
    const view = selectRecipeBuilderView(state);
    assert.notEqual(view.defaultOffsetPpm, "0");
    assert.equal(state.nutrients.inputs.offsetPpm, view.defaultOffsetPpm);
  });

  it("is not reset by hydrating a saved recipe", () => {
    const { state, apply } = withFruit();
    const saved = { ...state.nutrients, inputs: { ...state.nutrients.inputs, offsetPpm: "5" } };
    const hydrated = apply(state, {
      type: "hydrate",
      data: { ...state, lossAdjustment: state.lossInput, nutrients: saved }
    });
    assert.equal(hydrated.nutrients.inputs.offsetPpm, "5");
  });

  it("is not reset by edits that leave the primary ingredients alone", () => {
    const { state, apply } = withFruit();
    const custom = apply(state, {
      type: "setNutrients",
      nutrients: { ...state.nutrients, inputs: { ...state.nutrients.inputs, offsetPpm: "5" } }
    });
    const next = apply(custom, { type: "setFg", fg: "1.000" }, { type: "note/add", group: "primary" });
    assert.equal(next.nutrients.inputs.offsetPpm, "5");
  });

  it("applies a nutrient update queued before a hydrate to the hydrated data", () => {
    const { state, apply } = withFruit();
    const saved = { ...state.nutrients, inputs: { ...state.nutrients.inputs, offsetPpm: "5" } };
    const hydrated = apply(state, {
      type: "hydrate",
      data: { ...state, lossAdjustment: state.lossInput, nutrients: saved }
    });
    const next = apply(hydrated, {
      type: "updateNutrients",
      update: (current) => ({ ...current, inputs: { ...current.inputs, numberOfAdditions: "2" } }),
      silent: true
    });
    assert.equal(next.nutrients.inputs.offsetPpm, "5");
    assert.equal(next.nutrients.inputs.numberOfAdditions, "2");
    assert.equal(next.isDirty, false);
  });

  it("updates nutrients from the recipe's nutrient values and marks the recipe dirty", () => {
    const { state, apply } = withFruit();
    let received: unknown;
    const next = apply(state, {
      type: "updateNutrients",
      update: (current) => {
        received = current;
        return current;
      }
    });
    const view = selectRecipeBuilderView(state);
    assert.deepEqual(received, view.derived.nutrientValueForRecipe);
    // The recipe's volume and gravity basis is stored, as the web builder did.
    assert.equal(next.nutrients.inputs.volume, view.derived.nutrientValueForRecipe.inputs.volume);
    assert.equal(next.isDirty, true);
  });

  it("silent nutrient changes keep the recipe clean", () => {
    const { state, apply } = setup();
    const next = apply(state, { type: "setNutrients", nutrients: state.nutrients, silent: true });
    assert.equal(next.isDirty, false);
    assert.equal(apply(state, { type: "setNutrients", nutrients: state.nutrients }).isDirty, true);
  });
});

describe("stabilizers", () => {
  it("restores the default pH when pH tracking is turned off", () => {
    const { state, apply } = setup();
    const next = apply(
      state,
      { type: "stabilizers/setTakingPh", takingPh: true },
      { type: "stabilizers/setPhReading", phReading: "3.3" },
      { type: "stabilizers/setTakingPh", takingPh: false }
    );
    assert.equal(next.stabilizers.phReading, "3.6");
  });

  it("calculates results only when adding stabilizers", () => {
    const { state, apply } = setup();
    const base = apply(state, { type: "setIngredientsToTarget", og: 1.1, volume: 5 });
    assert.deepEqual(selectRecipeBuilderView(base).stabilizerResults, { sorbate: 0, sulfite: 0, campden: 0 });
    const next = apply(base, { type: "stabilizers/setAdding", adding: true }, { type: "stabilizers/setType", stabilizerType: "nameta" });
    const results = selectRecipeBuilderView(next).stabilizerResults;
    assert.ok(results.sulfite > 0 && results.campden > 0 && results.sorbate > 0);
  });
});

describe("additives", () => {
  it("fills unit and amount from a catalog additive", () => {
    const { state, apply } = setup();
    const base = apply(state, { type: "setIngredientsToTarget", og: 1.1, volume: 5 });
    const next = apply(base, {
      type: "additive/setName",
      lineId: "line-3",
      name: "Tannin",
      catalogItem: { id: "a1", name: "Tannin", dosage: "0.5", unit: "tsp" }
    });
    const line = next.additives[0]!;
    assert.equal(line.unit, "tsp");
    near(Number(line.amount), 2.5, 0.01);
    assert.equal(line.amountTouched, false);
  });

  it("accepts the numeric dosage the catalog API sends", () => {
    const { state, apply } = setup();
    const pick = (dosage: number | string) =>
      apply(state, {
        type: "additive/setName",
        lineId: "line-3",
        name: "Tannin",
        catalogItem: { id: "a1", name: "Tannin", dosage, unit: "tsp" }
      }).additives[0]!.amount;
    assert.equal(pick(0.5), pick("0.5"));
  });

  it("only renames for custom text", () => {
    const { state, apply } = setup();
    const next = apply(state, { type: "additive/setName", lineId: "line-3", name: "Oak" });
    assert.equal(next.additives[0]!.name, "Oak");
    assert.equal(next.additives[0]!.unit, "g");
  });

  it("converts a typed amount within the same dimension", () => {
    const { state, apply } = setup();
    const next = apply(
      state,
      { type: "additive/setAmount", lineId: "line-3", amount: "1000" },
      { type: "additive/setUnit", lineId: "line-3", unit: "kg" }
    );
    assert.equal(next.additives[0]!.unit, "kg");
    assert.equal(Number(next.additives[0]!.amount), 1);
  });

  it("adds, reorders and removes additive lines", () => {
    const { state, apply } = setup();
    const added = apply(state, { type: "additive/add" });
    assert.equal(added.additives.length, 2);
    const reordered = apply(added, { type: "additive/reorder", additives: [...added.additives].reverse() });
    assert.equal(reordered.additives[1]!.lineId, "line-3");
    assert.equal(apply(reordered, { type: "additive/remove", lineId: "line-3" }).additives.length, 1);
  });
});

describe("notes", () => {
  it("edits each note group separately", () => {
    const { state, apply } = setup();
    const next = apply(
      state,
      { type: "note/setText", group: "primary", lineId: "line-4", text: "Pitch" },
      { type: "note/setDetails", group: "primary", lineId: "line-4", details: "at 20 C" },
      { type: "note/add", group: "secondary" }
    );
    assert.deepEqual(next.notes.primary[0]!.content, ["Pitch", "at 20 C"]);
    assert.equal(next.notes.secondary.length, 2);
    const removed = apply(next, { type: "note/remove", group: "secondary", lineId: "line-5" });
    assert.equal(removed.notes.secondary.length, 1);
    assert.equal(removed.notes.primary.length, 1);
  });
});

describe("hydrate, reset and dirty tracking", () => {
  it("hydrates clean and remembers the payload", () => {
    const { state, apply } = setup();
    const dirty = apply(state, { type: "setFg", fg: "1.010" });
    const data = {
      unitDefaults: { weight: "kg", volume: "L" } as const,
      ingredients: [],
      fg: "1.000",
      additives: [],
      notes: { primary: [], secondary: [] },
      stabilizers: { adding: true, takingPh: false, phReading: "3.6", type: "kmeta" as const }
    };
    const hydrated = apply(dirty, { type: "hydrate", data });
    assert.equal(hydrated.isDirty, false);
    assert.equal(hydrated.hydratedRecipeData, data);
    assert.equal(hydrated.fg, "1.000");
    assert.deepEqual(hydrated.lossInput, { enabled: false, mode: "estimated", percentage: 0 });
    assert.equal(hydrated.nutrients.version, 2);
  });

  it("marks saved and dirty", () => {
    const { state, apply } = setup();
    const dirty = apply(state, { type: "markDirty" });
    assert.equal(dirty.isDirty, true);
    assert.equal(apply(dirty, { type: "markSaved" }).isDirty, false);
    assert.equal(apply(state, { type: "markSaved" }), state);
  });

  it("resets to a fresh recipe in the given units", () => {
    const { state, apply } = setup();
    const edited = apply(state, { type: "setFg", fg: "1.010" });
    const reset = apply(edited, { type: "reset", unitDefaults: { weight: "kg", volume: "L" } });
    assert.equal(reset.fg, "0.996");
    assert.equal(reset.isDirty, false);
    assert.equal(reset.hydratedRecipeData, null);
    assert.equal(reset.ingredients[0]!.amounts.volume.unit, "L");
  });

  it("exposes the inputs as stored recipe data", () => {
    const { state } = setup();
    const { recipeData } = selectRecipeBuilderView(state);
    assert.equal(recipeData.version, 2);
    assert.equal(recipeData.ingredients, state.ingredients);
    assert.deepEqual(recipeData.lossAdjustment, state.lossInput);
  });
});

describe("recipeDataForSave", () => {
  it("stores every builder field with version 2 and the web's flags", () => {
    const { state } = setup();
    const view = selectRecipeBuilderView(state);
    const saved = recipeDataForSave(view.data, { private: true });
    assert.deepEqual(Object.keys(saved), [
      "version", "unitDefaults", "ingredients", "fg", "additives", "stabilizers",
      "notes", "nutrients", "lossAdjustment", "flags"
    ]);
    assert.deepEqual(saved, { version: 2, ...view.data, flags: { private: true } });
    assert.deepEqual(recipeDataForSave(view.data, { private: false, advanced: true }).flags, {
      private: false,
      advanced: true
    });
  });
});
