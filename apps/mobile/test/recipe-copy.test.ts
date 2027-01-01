import assert from "node:assert/strict";
import test from "node:test";

import { buildRecipeDraft } from "@meadtools/recipe-workflows";
import { recipeDataV2Schema } from "@meadtools/schemas";

import { copiedRecipeDraft, recipeCopyKey } from "../src/recipes/recipe-copy";
import { createRecipeDraftStore } from "../src/recipes/recipe-draft-store";
import { ACCOUNT_A, ACCOUNT_B, createMemoryFileSystem } from "./support/outbox-fakes";

function publicRecipeData() {
  const result = buildRecipeDraft({
    batchVolume: { value: 5, unit: "gal" },
    targetAbv: 12,
    fermentationFinalGravity: 1.005,
    ingredients: [{ name: "Honey", role: "adjustable_fermentable" }],
    allowWaterFill: true,
    nutrients: {
      enabled: true,
      yeastBrand: "Lalvin",
      yeastStrain: "71B",
      nitrogenRequirement: "Medium",
      schedule: "tosna",
      numberOfAdditions: 4,
      goFermType: "Go-Ferm"
    },
    stabilizers: { enabled: false }
  });
  if (result.status !== "recipe") throw new Error("Invalid fixture");
  // Saved as another brewer's public recipe, with its own flags.
  return recipeDataV2Schema.parse({ ...result.recipeData, flags: { private: false, advanced: true } });
}

test("a public recipe copies into the builder without the owner's flags", () => {
  const data = publicRecipeData();
  const copy = copiedRecipeDraft({ id: 133, name: "  Key Lime Pie ", data, author: "larry_r" });

  assert.deepEqual(copy.details, {
    name: "Key Lime Pie",
    warnings: [],
    assumptions: [],
    copyOf: { recipeId: 133, author: "larry_r" }
  });
  assert.equal(copy.details.advanced, undefined, "the copy is saved like the web's Save a copy");
  assert.deepEqual(copy.data.ingredients, data.ingredients);
  assert.deepEqual(copy.data.nutrients, data.nutrients);
  assert.equal("flags" in copy.data, false);
  assert.equal("version" in copy.data, false);
});

test("each public recipe keeps one copy per account on the device", async () => {
  const { fileSystem, files } = createMemoryFileSystem();
  const store = createRecipeDraftStore(fileSystem);
  const copy = copiedRecipeDraft({ id: 133, name: "Key Lime Pie", data: publicRecipeData(), author: null });
  const key = recipeCopyKey(133);
  await store.writeDraft(ACCOUNT_A, key, copy);

  assert.equal(key, "copy-133");
  assert.deepEqual([...files.keys()], [`v1/user-7-https_preview_meadtools_example/draft-copy-133.json`]);
  // Stored as JSON, so undefined fields drop out.
  assert.deepEqual(await store.readDraft(ACCOUNT_A, key), JSON.parse(JSON.stringify(copy)));
  assert.equal(await store.readDraft(ACCOUNT_B, key), null, "another account never sees it");
  await assert.rejects(store.readDraft(ACCOUNT_A, "copy-0"), /Invalid recipe draft key/);
  await assert.rejects(store.readDraft(ACCOUNT_A, "copy-1a"), /Invalid recipe draft key/);

  // A kept copy whose source is unreadable is not opened.
  const path = [...files.keys()][0]!;
  const stored = JSON.parse(files.get(path)!);
  files.set(path, JSON.stringify({ ...stored, details: { ...stored.details, copyOf: { recipeId: "133", author: null } } }));
  assert.equal(await store.readDraft(ACCOUNT_A, key), null);
});
