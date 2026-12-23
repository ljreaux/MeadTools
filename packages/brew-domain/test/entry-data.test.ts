import assert from "node:assert/strict";
import test from "node:test";

import { abvEstimates, changesAbvEstimate } from "../src/abv-estimate";
import { brewEntryData, isSystemEntry, latestGravityReading, originalGravityReading } from "../src/entry-data";
import { groupEntriesByStage } from "../src/entry-stages";
import { gravityReadingDisplay, readGravity } from "../src/gravity-reading";
import { buildBrewRecipeStageData } from "../src/recipe-stage";

const gravity = (id: string, day: number, value: number, data: Record<string, unknown> | null) => ({
  id, type: "GRAVITY", datetime: `2026-11-0${day}T00:00:00.000Z`, title: null, note: null, gravity: value, data
});

test("entry data is empty when an entry has none", () => {
  for (const data of [null, undefined, "text", [1]]) assert.deepEqual(brewEntryData({ data }), {});
  assert.equal(isSystemEntry({ data: { source: "nutrient_basis" } }), true);
  assert.equal(isSystemEntry({ data: { hidden: true } }), true);
  assert.equal(isSystemEntry({ data: { source: "measured" } }), false);
});

test("the latest gravity skips hidden and nutrient basis rows", () => {
  const entries = [
    gravity("a", 1, 1.1, null),
    gravity("b", 2, 1.05, { readingRole: "GENERAL" }),
    gravity("c", 3, 1.09, { source: "nutrient_basis" }),
    gravity("d", 4, 12, { source: "abv_estimate", hidden: true })
  ];
  assert.equal(latestGravityReading(entries)?.id, "b");
  assert.equal(latestGravityReading([]), null);
});

test("a brew with several OGs uses the latest, as its stage data does", () => {
  const entries = [
    gravity("late", 3, 1.11, { readingRole: "OG" }),
    gravity("early", 1, 1.1, { readingRole: "OG" }),
    gravity("hidden", 4, 1.2, { readingRole: "OG", hidden: true }),
    gravity("general", 5, 1.05, { readingRole: "GENERAL" })
  ];
  const { actual } = buildBrewRecipeStageData({
    recipeSnapshot: null, currentVolumeLiters: null, latestGravity: null, entries
  });
  assert.equal(originalGravityReading(entries)?.id, "late");
  assert.equal(actual.originalGravity?.entryId, "late");
});

test("entries are grouped by the stage they were logged in", () => {
  const entries = [
    { id: "1", type: "NOTE", data: null },
    { id: "2", type: "STAGE_CHANGE", data: { from: "PLANNED", to: "PRIMARY" } },
    { id: "3", type: "GRAVITY", data: null },
    { id: "4", type: "STAGE_CHANGE", data: { from: "PRIMARY", to: "nowhere" } },
    { id: "5", type: "NOTE", data: null }
  ];
  const ids = (stage: Parameters<typeof groupEntriesByStage>[0], list: typeof entries) =>
    groupEntriesByStage(stage, list).map((group) => [group.stage, group.entries.map((entry) => entry.id).join("")]);
  assert.deepEqual(ids("PRIMARY", entries), [["PLANNED", "12"], ["PRIMARY", "345"]]);
  assert.deepEqual(ids("BULK_AGE", entries.slice(4)), [["BULK_AGE", "5"]]);
  assert.deepEqual(ids("PRIMARY", []), []);
});

test("the ABV estimate starts at zero with the OG and follows the measured FG", () => {
  const dated = (entry: ReturnType<typeof gravity>) => ({ ...entry, datetime: new Date(entry.datetime) });
  const estimates = abvEstimates({
    entries: [
      dated(gravity("og", 1, 1.1, { readingRole: "OG", source: "measured" })),
      dated(gravity("mid", 2, 1.05, { readingRole: "GENERAL", source: "measured" })),
      dated(gravity("fg", 3, 1, { readingRole: "FG", source: "measured" }))
    ],
    recipeSnapshot: null, currentVolumeLiters: 4, latestGravity: 1
  });
  assert.deepEqual(estimates.map(({ estimate }) => [estimate.eventEntryId, estimate.og, estimate.fg]), [
    ["og", 1.1, null],
    ["fg", 1.1, 1]
  ]);
  assert.equal(estimates[0].estimate.abv, 0);
  assert.ok(estimates[1].estimate.abv > 12 && estimates[1].estimate.abv < 15);
  assert.equal(estimates[1].estimate.currentVolumeLiters, 4);

  assert.equal(changesAbvEstimate({ type: "GRAVITY", data: { readingRole: "FG", source: "recipe" } }), false);
  assert.equal(changesAbvEstimate({ type: "GRAVITY", data: { source: "abv_estimate", readingRole: "OG" } }), false);
  assert.equal(changesAbvEstimate({ type: "ADDITION", data: { kind: "INGREDIENT", meta: { stage: "SECONDARY" } } }), true);
  assert.equal(changesAbvEstimate({ type: "NOTE", data: null }), false);
});

test("a gravity is saved in SG with how it was typed", () => {
  assert.equal(readGravity(1.05, "SG")?.sg, 1.05);
  assert.equal(readGravity(Number.NaN, "SG"), null);
  const og = { apply: true, factor: 1, originalGravity: 1.1 };
  const corrected = readGravity(12, "BRIX", og);
  assert.ok(corrected && corrected.sg < readGravity(12, "BRIX")!.sg);
  assert.equal(gravityReadingDisplay(corrected).ogUsed, 1.1);
  assert.equal(readGravity(12, "BRIX", { ...og, factor: 0 }), null);
  // Without a usable OG there is nothing to correct from, and the entry says so.
  const uncorrected = readGravity(12, "BRIX", { ...og, originalGravity: null });
  assert.equal(uncorrected?.correction, null);
  assert.equal(gravityReadingDisplay(uncorrected!).refractometerCorrectionApplied, false);
});
