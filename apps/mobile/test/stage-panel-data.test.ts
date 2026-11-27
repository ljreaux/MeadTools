import assert from "node:assert/strict";
import test from "node:test";

import type { BrewResponse } from "@meadtools/api-contract";
import { entryPayload } from "@meadtools/brew-domain/entry-payload";
import { buildBrewAddition } from "@meadtools/brew-domain/planned-additions";

import { traditionalRecipeFixture } from "../../web/lib/utils/__fixtures__/recipeDerivedFixtures";
import {
  goFermNotUsedInput,
  missingIngredientInputs,
  recipeNoteInput,
  stagePanelData
} from "../src/brews/stage-panel-data";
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
