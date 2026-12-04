import assert from "node:assert/strict";
import test from "node:test";

import type { BrewResponse } from "@meadtools/api-contract";
import { entryPayload } from "@meadtools/brew-domain/entry-payload";
import { buildBrewAddition, getPlannedIngredientAmounts } from "@meadtools/brew-domain/planned-additions";
import { getIngredientAmount } from "@meadtools/brew-domain/stage-panels";

import { backsweetenedMetricRecipeFixture, traditionalRecipeFixture } from "../../web/lib/utils/__fixtures__/recipeDerivedFixtures";
import {
  applyScaledSuggestion,
  goFermNotUsedInput,
  missingAdditiveInputs,
  missingIngredientInputs,
  missingSecondaryInputs,
  recipeNoteInput,
  scaledSuggestions,
  secondaryNoteInput,
  stagePanelData,
  supplementalStabilizerInputs
} from "../src/brews/stage-panel-data";
import { plannedAdditionRows } from "../src/entries/planned-additions";
import { createOutboxRecord } from "../src/outbox/entry-outbox-record";
import { ACCOUNT_A, uuidSequence } from "./support/outbox-fakes";

const at = new Date("2026-11-24T12:00:00.000Z");
const translate = (_key: string, fallback: string) => fallback;
const nextId = uuidSequence();
const brew = {
  id: "panel-brew",
  recipe_id: 4,
  stage: "PRIMARY",
  recipe_snapshot: {
    dataV2: { ...traditionalRecipeFixture, notes: { primary: [{ lineId: "stir", content: ["Stir daily", ""] }], secondary: [] } }
  },
  current_volume_liters: null,
  latest_gravity: null,
  entries: []
} as unknown as BrewResponse;
const queue = (payload: Parameters<typeof createOutboxRecord>[0]["input"]["payload"]) =>
  createOutboxRecord({ account: ACCOUNT_A, clientEntryId: nextId(), now: at.getTime(), input: { brewId: brew.id, payload } });

test("log missing saves each unlogged primary ingredient exactly as the web does", () => {
  const inputs = missingIngredientInputs(brew, [], translate, at);
  assert.deepEqual(inputs.map((input) => input.payload.data?.recipeIngredientId), ["traditional-water", "traditional-honey"]);
  const honeyLine = traditionalRecipeFixture.ingredients[1];
  // The web's Log missing ingredients payload for the same line.
  const web = buildBrewAddition({
    name: honeyLine.name,
    amount: 3,
    unit: "lb",
    recipeIngredientId: "traditional-honey",
    source: "recipe_ingredient",
    meta: { plannedAmount: 3, plannedUnit: "lb", catalogReference: undefined },
    datetime: at.toISOString()
  }, translate);
  assert.deepEqual(inputs[1].payload, { ...web, datetime: at.toISOString() });

  // Once queued, they count as logged (queued) and are no longer missing.
  const records = inputs.map((input) => queue(input.payload));
  const data = stagePanelData(brew, records);
  assert.equal(data.primary.missingIngredients.length, 0);
  assert.ok(data.primary.ingredients.every((row) => row.isLogged && data.status(row.logged?.entryId) === "queued"));
  assert.deepEqual(missingIngredientInputs(brew, records, translate, at), []);
});

test("logged items on the server read as logged, queued ones as queued", () => {
  const [water] = missingIngredientInputs(brew, [], translate, at);
  const record = queue(water.payload);
  const serverEntry = {
    id: record.clientEntryId, type: "ADDITION", datetime: at.toISOString(), title: water.payload.title ?? null, note: null,
    gravity: null, temperature: null, temp_units: null, user_id: 1, data: JSON.parse(JSON.stringify(water.payload.data))
  };
  const synced = { ...brew, entries: [serverEntry] } as unknown as BrewResponse;
  const data = stagePanelData(synced, [record]);
  const row = data.primary.ingredients.find((item) => item.id === "traditional-water")!;
  assert.deepEqual([row.isLogged, data.status(row.logged?.entryId)], [true, "logged"]);
  assert.equal(data.status(null), null);
});

test("Go-Ferm can be marked not used once, and notes are logged with their recipe note ID", () => {
  const input = goFermNotUsedInput(brew, [], translate, at)!;
  assert.equal(input.payload.data?.source, "recipe_go_ferm");
  assert.deepEqual([input.payload.data?.amount, input.payload.data?.meta?.goFermUsed], [0, false]);
  assert.equal(goFermNotUsedInput(brew, [queue(input.payload)], translate, at), null);

  const note = stagePanelData(brew, []).primary.notes[0];
  const noteInput = recipeNoteInput(brew.id, note, at);
  assert.deepEqual(noteInput.payload, {
    ...entryPayload.note("Stir daily", "Recipe primary note", { source: "recipe_primary_note", recipeNoteId: "stir" }, at.toISOString()),
    datetime: at.toISOString()
  });
  const queued = stagePanelData(brew, [queue(noteInput.payload)]);
  assert.deepEqual([queued.primary.notesDone, queued.noteStatus("stir")], [1, "queued"]);
});

test("the planned summary needs a linked recipe", () => {
  assert.equal(stagePanelData(brew, []).planned.hasRecipe, true);
  assert.equal(stagePanelData({ ...brew, recipe_id: null } as BrewResponse, []).planned.hasRecipe, false);
  assert.equal(stagePanelData(brew, []).volumeUnit, traditionalRecipeFixture.unitDefaults.volume);
});

const secondaryBrew = {
  ...brew,
  id: "secondary-brew",
  stage: "SECONDARY",
  current_volume_liters: 30,
  recipe_snapshot: {
    dataV2: {
      ...backsweetenedMetricRecipeFixture,
      additives: [{ lineId: "tannin", name: "Tannin", amount: "2", unit: "g", amountTouched: true, amountDim: "weight" }],
      notes: { primary: [], secondary: [{ lineId: "rack", content: ["Rack off fruit", ""] }] }
    }
  }
} as unknown as BrewResponse;

test("log missing additions saves secondary ingredients exactly as the web does, scaled when asked", () => {
  const [cherry] = missingSecondaryInputs(secondaryBrew, [], translate, at);
  const line = backsweetenedMetricRecipeFixture.ingredients.find((item) => item.lineId === "metric-cherry")!;
  const { amount, unit } = getIngredientAmount(line);
  const web = buildBrewAddition({
    name: line.name, amount, unit, recipeIngredientId: "metric-cherry", kind: "INGREDIENT", source: "recipe_ingredient",
    meta: { plannedAmount: amount, plannedUnit: unit, ...getPlannedIngredientAmounts(line), stage: "SECONDARY" },
    datetime: at.toISOString()
  }, translate);
  assert.deepEqual(cherry.payload, { ...web, datetime: at.toISOString() });

  // Scaled to the current volume, as after the web's Scale secondary ingredients.
  const scaled = scaledSuggestions(secondaryBrew, []);
  const suggestion = scaled.ingredients.get("metric-cherry")!;
  assert.ok(suggestion && suggestion.basisAmount !== amount);
  const [scaledCherry] = missingSecondaryInputs(secondaryBrew, [], translate, at, scaled);
  assert.deepEqual([scaledCherry.payload.data?.amount, scaledCherry.payload.data?.meta?.plannedAmount], [
    Number(suggestion.basisAmount.toFixed(6)), suggestion.basisAmount
  ]);

  // A planned row opened after scaling carries the same scaled amounts.
  const row = plannedAdditionRows(secondaryBrew, [], (index) => `Nutrient addition ${index}`).rows.find((item) => item.id === "ingredient:metric-cherry")!;
  const scaledRow = applyScaledSuggestion(row, scaled);
  assert.deepEqual([scaledRow.amount, scaledRow.weightAmount, scaledRow.volumeAmount], [suggestion.basisAmount, suggestion.weightAmount, suggestion.volumeAmount]);

  const queued = [queue({ ...cherry.payload })];
  assert.deepEqual(missingSecondaryInputs(secondaryBrew, queued, translate, at), []);
  assert.equal(stagePanelData(secondaryBrew, queued).secondary.ingredientsDone, 1);
});

test("additives and secondary notes are logged as the web logs them", () => {
  const [tannin] = missingAdditiveInputs(secondaryBrew, [], translate, at);
  assert.deepEqual(tannin.payload, {
    ...buildBrewAddition({
      name: "Tannin", amount: 2, unit: "g", recipeAdditiveId: "tannin", kind: "OTHER", source: "recipe_additive",
      meta: { plannedAmount: 2, plannedUnit: "g", stage: "SECONDARY" }, datetime: at.toISOString()
    }, translate),
    datetime: at.toISOString()
  });

  const note = stagePanelData(secondaryBrew, []).secondary.notes[0];
  const input = secondaryNoteInput(secondaryBrew.id, note, at);
  assert.deepEqual(input.payload.data, { source: "recipe_secondary_note", recipeNoteId: "rack" });
  const queued = stagePanelData(secondaryBrew, [queue(input.payload)]);
  assert.deepEqual([queued.secondary.notesDone, queued.noteStatus("rack")], [1, "queued"]);
  // Without stabilizers logged there is nothing supplemental to add.
  assert.deepEqual(supplementalStabilizerInputs(secondaryBrew, [], translate, at), []);
});
