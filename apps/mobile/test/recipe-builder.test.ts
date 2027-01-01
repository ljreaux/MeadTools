import assert from "node:assert/strict";
import test from "node:test";

import { calculateNutrientDerivedState, syncNutrientAutoFields } from "@meadtools/core/nutrients";
import {
  applyRecipeBuilderAction,
  createRecipeBuilderState,
  selectRecipeBuilderView,
  type RecipeBuilderDeps
} from "@meadtools/recipe-builder";

import {
  abvTargetOutOfRange,
  convertTargetText,
  maxTargetAbv,
  targetOg
} from "../src/recipes/builder-targets";
import { moveItem, neighbourInGroup, swapItems } from "../src/recipes/move-item";
import { builderUnitDefaults } from "../src/recipes/recipe-builder-units";
import { nextNutrientData } from "../src/tools/nutrient-edit";
import { createRecipeDraftStore } from "../src/recipes/recipe-draft-store";
import { recipeSaveFailure } from "../src/recipes/recipe-save-failure";
import { ConnectionError } from "../src/api/errors";
import { MeadToolsApiError, MeadToolsContractError } from "@meadtools/api-client";
import { ACCOUNT_A, ACCOUNT_B, createMemoryFileSystem, uuidSequence } from "./support/outbox-fakes";

const deps: RecipeBuilderDeps = { createLineId: uuidSequence() };

function editedDraft() {
  let state = createRecipeBuilderState(deps);
  const [water, honey] = state.ingredients;
  state = applyRecipeBuilderAction(state, { type: "ingredient/setVolumeValue", lineId: water!.lineId, value: "4" }, deps);
  state = applyRecipeBuilderAction(state, { type: "ingredient/setWeightValue", lineId: honey!.lineId, value: "3" }, deps);
  state = applyRecipeBuilderAction(state, { type: "loss/setEnabled", enabled: true }, deps);
  return selectRecipeBuilderView(state).data;
}

test("a draft is saved atomically per account and read back", async () => {
  const { fileSystem, files, log } = createMemoryFileSystem();
  const store = createRecipeDraftStore(fileSystem);
  const draft = editedDraft();

  await store.write(ACCOUNT_A, draft);

  assert.deepEqual(log, [
    "write v1/user-7-https_preview_meadtools_example/builder.json.tmp",
    "move v1/user-7-https_preview_meadtools_example/builder.json.tmp -> v1/user-7-https_preview_meadtools_example/builder.json"
  ]);
  assert.deepEqual([...files.keys()], ["v1/user-7-https_preview_meadtools_example/builder.json"]);
  assert.deepEqual(await store.read(ACCOUNT_A), draft);
  assert.equal(await store.read(ACCOUNT_B), null, "another account never sees the draft");
});

test("hydrating a saved draft restores the same results", async () => {
  const { fileSystem } = createMemoryFileSystem();
  const store = createRecipeDraftStore(fileSystem);
  const draft = editedDraft();
  await store.write(ACCOUNT_A, draft);

  const loaded = await store.read(ACCOUNT_A);
  assert.ok(loaded);
  const restored = applyRecipeBuilderAction(createRecipeBuilderState(deps), { type: "hydrate", data: loaded }, deps);
  const before = selectRecipeBuilderView(
    applyRecipeBuilderAction(createRecipeBuilderState(deps), { type: "hydrate", data: draft }, deps)
  );
  const after = selectRecipeBuilderView(restored);
  assert.equal(after.derived.ogPrimary, before.derived.ogPrimary);
  assert.equal(after.derived.totalVolume, before.derived.totalVolume);
  assert.deepEqual(after.data.lossAdjustment, before.data.lossAdjustment);
  assert.equal(restored.isDirty, false);
});

test("a damaged or outdated draft reads as missing, and clear removes it", async () => {
  const { fileSystem, files } = createMemoryFileSystem();
  const store = createRecipeDraftStore(fileSystem);
  const path = "v1/user-7-https_preview_meadtools_example/builder.json";

  files.set(path, "{not json");
  assert.equal(await store.read(ACCOUNT_A), null);
  files.set(path, JSON.stringify({ version: 2, data: editedDraft() }));
  assert.equal(await store.read(ACCOUNT_A), null);
  const { nutrients: _nutrients, ...withoutNutrients } = editedDraft();
  files.set(path, JSON.stringify({ version: 1, data: withoutNutrients }));
  assert.equal(await store.read(ACCOUNT_A), null, "nutrients are required, as on the web");

  await store.write(ACCOUNT_A, editedDraft());
  await store.clear(ACCOUNT_A);
  assert.equal(await store.read(ACCOUNT_A), null);
});

test("changes to a saved recipe are kept per recipe, apart from the new-recipe draft", async () => {
  const { fileSystem, files } = createMemoryFileSystem();
  const store = createRecipeDraftStore(fileSystem);
  const newDraft = editedDraft();
  const edit = { data: editedDraft(), name: "Plain Traditional", private: true, notify: false };
  await store.write(ACCOUNT_A, newDraft);
  await store.writeEdit(ACCOUNT_A, 12, edit);

  assert.deepEqual([...files.keys()].sort(), [
    "v1/user-7-https_preview_meadtools_example/builder.json",
    "v1/user-7-https_preview_meadtools_example/recipe-12.json"
  ]);
  assert.deepEqual(await store.readEdit(ACCOUNT_A, 12), edit);
  assert.equal(await store.readEdit(ACCOUNT_A, 13), null);
  assert.equal(await store.readEdit(ACCOUNT_B, 12), null, "another account never sees the changes");
  assert.deepEqual(await store.read(ACCOUNT_A), newDraft, "the new-recipe draft is untouched");

  files.set("v1/user-7-https_preview_meadtools_example/recipe-12.json", JSON.stringify({ version: 1, ...edit, name: 3 }));
  assert.equal(await store.readEdit(ACCOUNT_A, 12), null);
  await store.writeEdit(ACCOUNT_A, 12, edit);
  await store.clearEdit(ACCOUNT_A, 12);
  assert.equal(await store.readEdit(ACCOUNT_A, 12), null);
  assert.deepEqual(await store.read(ACCOUNT_A), newDraft);
});

test("new recipes follow the device's measurement system", () => {
  assert.deepEqual(builderUnitDefaults("metric"), { weight: "kg", volume: "L" });
  assert.deepEqual(builderUnitDefaults("us"), { weight: "lb", volume: "gal" });
  assert.deepEqual(builderUnitDefaults("uk"), { weight: "lb", volume: "gal" });
  assert.deepEqual(builderUnitDefaults(undefined), { weight: "lb", volume: "gal" });
});

test("targets read SG as typed and ABV at the estimated FG", () => {
  assert.equal(targetOg("1.100", "SG", "0.996"), 1.1);
  assert.equal(targetOg("1,100", "SG", "0.996"), 1.1);
  assert.equal(targetOg("1.", "SG", "0.996"), null, "half-typed input waits");
  const og = targetOg("13", "ABV", "0.996");
  assert.ok(og !== null && og > 1.09 && og < 1.11);
  assert.equal(targetOg("13", "ABV", ""), null);
});

test("ABV targets stop at what an OG of 1.300 can reach", () => {
  const max = maxTargetAbv("0.996");
  assert.ok(max !== null && max > 40);
  assert.equal(abvTargetOutOfRange("", "0.996"), false);
  assert.equal(abvTargetOutOfRange("14", "0.996"), false);
  assert.equal(abvTargetOutOfRange("-1", "0.996"), true);
  assert.equal(abvTargetOutOfRange(String(Math.ceil(max!)), "0.996"), true);
});

test("switching the target unit converts the typed value like the web form", () => {
  assert.equal(convertTargetText("en", "1.100", "SG", "ABV", "0.996"), "13.79");
  assert.equal(convertTargetText("de", "1,100", "SG", "ABV", "0.996"), "13,79");
  assert.equal(convertTargetText("en", "13.79", "ABV", "SG", "0.996"), "1.1");
  assert.equal(convertTargetText("en", "abc", "SG", "ABV", "0.996"), "abc");
  assert.equal(convertTargetText("en", "1.100", "SG", "SG", "0.996"), "1.100");
});

const cherry = { id: 15, name: "Cherry, Sweet", sugar_content: "13.63", water_content: "82.2", category: "fruit" };

/** Water 4 gal, honey 3 lb and sweet cherries 5 lb, like the device checks. */
function fruitRecipe() {
  let state = createRecipeBuilderState(deps, { weight: "lb", volume: "gal" });
  const apply = (action: Parameters<typeof applyRecipeBuilderAction>[1]) => {
    state = applyRecipeBuilderAction(state, action, deps);
  };
  const [water, honey] = state.ingredients;
  apply({ type: "ingredient/setVolumeValue", lineId: water!.lineId, value: "4" });
  apply({ type: "ingredient/setWeightValue", lineId: honey!.lineId, value: "3" });
  apply({ type: "ingredient/add" });
  const fruit = state.ingredients[2]!.lineId;
  apply({ type: "ingredient/selectCatalog", lineId: fruit, item: cherry });
  apply({ type: "ingredient/setWeightValue", lineId: fruit, value: "5" });
  return { state, fruit, apply: (action: Parameters<typeof applyRecipeBuilderAction>[1]) => (apply(action), state) };
}

const nutrientEdit = (action: Parameters<typeof nextNutrientData>[1]) => ({
  type: "updateNutrients" as const,
  update: (current: Parameters<typeof nextNutrientData>[0]) => nextNutrientData(current, action)
});

test("recipe nutrients follow the primary volume, gravity and fruit offset", () => {
  const recipe = fruitRecipe();
  let state = recipe.apply({ type: "updateNutrients", update: syncNutrientAutoFields, silent: true });
  assert.equal(state.isDirty, true, "the ingredient edits made the draft dirty");
  state = recipe.apply(nutrientEdit({ type: "setNitrogenRequirement", value: "High" }));
  state = recipe.apply(nutrientEdit({ type: "toggleNutrient", key: "fermK" }));

  const view = selectRecipeBuilderView(state);
  const nutrients = view.derived.nutrientValueForRecipe;
  assert.equal(nutrients.inputs.volume, "4.822");
  assert.equal(nutrients.inputs.volumeUnits, "gal");
  assert.equal(Number(nutrients.inputs.sg).toFixed(3), (1 + view.derived.ogPrimary - 0.996).toFixed(3));
  assert.equal(nutrients.inputs.offsetPpm, view.defaultOffsetPpm);
  assert.ok(Number(view.defaultOffsetPpm) > 0, "the cherries add a fruit offset");
  assert.equal(nutrients.selected.nitrogenRequirement, "High");
  assert.deepEqual(nutrients.selected.selectedNutrients, { fermO: true, fermK: true, dap: false, other: false });
  assert.equal(syncNutrientAutoFields(nutrients), nutrients, "automatic fields are already filled in");
  const derived = calculateNutrientDerivedState(nutrients);
  assert.ok(derived.targetYanPpm > 0 && derived.nutrientAdditions.totalGrams.fermO > 0);
});

test("changing a primary ingredient resets an edited fruit offset, as on the web", () => {
  const recipe = fruitRecipe();
  let state = recipe.apply(nutrientEdit({ type: "setOffsetPpm", value: "10" }));
  assert.equal(selectRecipeBuilderView(state).derived.nutrientValueForRecipe.inputs.offsetPpm, "10");

  state = recipe.apply({ type: "setFg", fg: "1.000" });
  assert.equal(selectRecipeBuilderView(state).derived.nutrientValueForRecipe.inputs.offsetPpm, "10", "an FG change keeps it");

  state = recipe.apply({ type: "ingredient/setWeightValue", lineId: recipe.fruit, value: "8" });
  const view = selectRecipeBuilderView(state);
  assert.equal(view.derived.nutrientValueForRecipe.inputs.offsetPpm, view.defaultOffsetPpm);
  assert.notEqual(view.defaultOffsetPpm, "10");
});

test("moving a line swaps it with its neighbour, like the web's drag list", () => {
  assert.deepEqual(moveItem(["a", "b", "c"], 0, 1), ["b", "a", "c"]);
  assert.deepEqual(moveItem(["a", "b", "c"], 2, -1), ["a", "c", "b"]);
  const original = ["a", "b"];
  moveItem(original, 0, 1);
  assert.deepEqual(original, ["a", "b"], "the list is not changed in place");
});

test("an ingredient moves within its primary or secondary group", () => {
  const lines = [
    { id: "honey", secondary: false },
    { id: "fruit", secondary: true },
    { id: "water", secondary: false },
    { id: "oak", secondary: true }
  ];
  const sameGroup = (a: { secondary: boolean }, b: { secondary: boolean }) => a.secondary === b.secondary;
  assert.equal(neighbourInGroup(lines, 2, -1, sameGroup), 0, "water skips the fruit to reach honey");
  assert.equal(neighbourInGroup(lines, 0, -1, sameGroup), null, "honey is first in primary");
  assert.equal(neighbourInGroup(lines, 1, 1, sameGroup), 3);
  assert.equal(neighbourInGroup(lines, 3, 1, sameGroup), null, "oak is last in secondary");
  assert.deepEqual(
    swapItems(lines, 0, 2).map((line) => line.id),
    ["water", "fruit", "honey", "oak"],
    "the secondary lines keep their places"
  );
  assert.deepEqual(lines.map((line) => line.id), ["honey", "fruit", "water", "oak"], "the list is not changed in place");
});

test("a failed save says why, so the kept draft can be saved again", () => {
  assert.equal(recipeSaveFailure(new ConnectionError(new TypeError("Network request failed"))), "offline");
  assert.equal(recipeSaveFailure(new MeadToolsApiError(401, { error: "Unauthorized" })), "session");
  assert.equal(recipeSaveFailure(new MeadToolsApiError(404, { error: "Recipe not found" })), "missing");
  assert.equal(recipeSaveFailure(new MeadToolsApiError(403, { error: "You are not authorized to update this recipe" })), "missing");
  assert.equal(recipeSaveFailure(new MeadToolsApiError(500, { error: "Failed to update recipe" })), "failed");
  assert.equal(recipeSaveFailure(new MeadToolsContractError("bad", {})), "failed");
});
