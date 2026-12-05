import assert from "node:assert/strict";
import test from "node:test";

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
import { builderUnitDefaults } from "../src/recipes/recipe-builder-units";
import { createRecipeDraftStore } from "../src/recipes/recipe-draft-store";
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
