import test from "node:test";
import assert from "node:assert/strict";
import { buildRecipeDraft, createTraditionalMead } from "@meadtools/recipe-workflows";
import { inspectChatDraft } from "@meadtools/recipe-workflows/chat-draft";
import { encodeDraftHandoff } from "@meadtools/recipe-workflows/draft-handoff";
import { openDraftHandoff } from "./draft-handoff";

test("sign-in return preserves edited draft and leaves home/source recipes alone", () => {
  const result = buildRecipeDraft({
    batchVolume: { value: 1, unit: "gal" },
    targetAbv: 10,
    fermentationFinalGravity: 0.999,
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
  const token = encodeDraftHandoff({
    version: 1,
    name: "Test",
    recipeData: result.recipeData,
    warnings: result.warnings,
    assumptions: result.assumptions
  });
  const values = new Map([
    ["meadtools:recipe::draft", "home draft"],
    ["saved-recipe:42", "original"]
  ]);
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    }
  };
  const id = "00000000-0000-4000-8000-000000000000";
  const opened = openDraftHandoff(
    `https://meadtools.com/recipe-draft#${token}`,
    storage,
    () => id
  );
  assert.ok(!opened.returnPath.includes(token));
  const edited = { ...result.recipeData, fg: "1.005" };
  storage.setItem(opened.key, JSON.stringify(edited));
  const returned = openDraftHandoff(
    `https://meadtools.com${opened.returnPath}`,
    storage,
    () => {
      throw new Error("Should reuse draft");
    }
  );
  assert.equal(returned.key, opened.key);
  assert.equal(JSON.parse(storage.getItem(returned.key)!).fg, "1.005");
  assert.equal(storage.getItem("meadtools:recipe::draft"), "home draft");
  assert.equal(storage.getItem("saved-recipe:42"), "original");
});


test("nutrient-less handoffs hydrate their recipe and preserve edits when resumed", () => {
  const result = createTraditionalMead({
    batchVolume: { value: 1, unit: "gal" },
    targetOriginalGravity: 1.1,
    fermentationFinalGravity: 0.996,
    nutrients: { enabled: false },
    stabilizers: { enabled: false }
  });
  if (result.status !== "recipe") throw new Error("Invalid fixture");
  assert.equal(result.recipeData.nutrients, undefined);
  const token = encodeDraftHandoff({ version: 1, name: "No nutrients", recipeData: result.recipeData, warnings: result.warnings, assumptions: result.assumptions });
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); }
  };
  const opened = openDraftHandoff(`https://meadtools.com/recipe-draft#${token}`, storage, () => "00000000-0000-4000-8000-000000000000");
  const recipe = JSON.parse(storage.getItem(opened.key)!);
  assert.deepEqual(recipe.ingredients, result.recipeData.ingredients);
  assert.equal(recipe.fg, "0.996");
  assert.equal(recipe.nutrients.version, 2);
  assert.equal(typeof recipe.nutrients.inputs.sg, "string");
  assert.equal(typeof recipe.nutrients.inputs.offsetPpm, "string");
  // Simulate an older pending handoff with edits and no nutrient object.
  delete recipe.nutrients;
  recipe.fg = "1.005";
  storage.setItem(opened.key, JSON.stringify(recipe));
  openDraftHandoff(`https://meadtools.com${opened.returnPath}`, storage, () => { throw new Error("Must resume"); });
  const resumed = JSON.parse(storage.getItem(opened.key)!);
  assert.deepEqual(resumed.ingredients, result.recipeData.ingredients);
  assert.equal(resumed.fg, "1.005");
  assert.equal(resumed.nutrients.version, 2);
  assert.equal(result.recipeData.nutrients, undefined);
});

test("an authorized MCP draft opens in the same editable builder and strips the remote reference", () => {
  const result = createTraditionalMead({
    batchVolume: { value: 1, unit: "gal" },
    targetOriginalGravity: 1.1,
    fermentationFinalGravity: 0.996,
    nutrients: { enabled: false },
    stabilizers: { enabled: false }
  });
  if (result.status !== "recipe") throw new Error("Invalid fixture");
  const handoff = {
    version: 1 as const,
    name: "Key Lime Pie — 1 Gallon",
    recipeData: result.recipeData,
    assumptions: result.assumptions,
    warnings: result.warnings
  };
  handoff.recipeData.notes.secondary = [{ lineId: "lime", content: ["Add lime 🍋", ""] }];
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); }
  };
  const id = "00000000-0000-4000-8000-000000000000";
  const url = "https://meadtools.com/recipe-draft#mcp-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const opened = openDraftHandoff(url, storage, () => id, handoff);
  assert.equal(opened.returnPath, `/recipe-draft?draft=${id}`);
  assert.deepEqual(opened.handoff, handoff);
  assert.deepEqual(JSON.parse(values.get(opened.key)!).notes, handoff.recipeData.notes);
});

test("a chat draft opens as a local copy and leaves earlier copies alone", () => {
  const recipeDraftInput = {
    name: "Chat traditional",
    batchVolume: { value: 1, unit: "gal" as const },
    targetAbv: 10,
    fermentationFinalGravity: 0.999,
    ingredients: [
      { name: "Honey", role: "adjustable_fermentable" as const }
    ],
    allowWaterFill: true,
    nutrients: {
      enabled: true as const,
      yeastBrand: "Lalvin",
      yeastStrain: "71B",
      nitrogenRequirement: "Medium" as const,
      schedule: "tosna" as const,
      numberOfAdditions: 4,
      goFermType: "Go-Ferm" as const
    },
    stabilizers: { enabled: false as const }
  };
  const built = buildRecipeDraft(recipeDraftInput);
  if (built.status !== "recipe") throw new Error("Invalid fixture");
  const inspected = inspectChatDraft({
    recipeData: built.recipeData,
    recipeDraftInput
  });
  if (inspected.status !== "ready") throw new Error("Draft should be ready");

  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value)
  };
  const ids = [
    "00000000-0000-4000-8000-000000000001",
    "00000000-0000-4000-8000-000000000002"
  ];
  const open = () =>
    openDraftHandoff(
      "https://meadtools.com/recipe-draft",
      storage,
      () => ids.shift()!,
      inspected.handoff
    );
  const first = open();
  assert.equal(
    first.returnPath,
    "/recipe-draft?draft=00000000-0000-4000-8000-000000000001"
  );
  assert.equal(first.handoff.name, "Chat traditional");
  storage.setItem(first.key, "edited");
  const second = open();
  assert.notEqual(second.key, first.key);
  assert.equal(storage.getItem(first.key), "edited");
});
