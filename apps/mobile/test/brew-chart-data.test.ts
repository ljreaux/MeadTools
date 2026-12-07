import assert from "node:assert/strict";
import test from "node:test";

import type { BrewResponse } from "@meadtools/api-contract";
import { entryPayload } from "@meadtools/brew-domain/entry-payload";
import { buildManualBrewChartData } from "@meadtools/brew-domain/brew-charts";

import { brewChartData, brewChartEntries } from "../src/brews/brew-chart-data";
import { createOutboxRecord, withDelivery } from "../src/outbox/entry-outbox-record";
import { ACCOUNT_A, uuidSequence } from "./support/outbox-fakes";

const nextId = uuidSequence();
const og = {
  id: "og", type: "GRAVITY", datetime: "2026-11-01T12:00:00.000Z", title: "Original gravity", note: null, gravity: 1.1,
  temperature: null, temp_units: null, user_id: 1, data: { readingRole: "OG", source: "measured" }
};
const brew = {
  id: "chart-brew", recipe_id: null, stage: "PRIMARY", gravity_unit_preference: "SG", recipe_snapshot: null,
  current_volume_liters: null, latest_gravity: 1.1, entries: [og]
} as unknown as BrewResponse;
const queue = (payload: Parameters<typeof createOutboxRecord>[0]["input"]["payload"], measuredAt: string) =>
  createOutboxRecord({ account: ACCOUNT_A, clientEntryId: nextId(), now: Date.parse(measuredAt), input: { brewId: brew.id, payload: { ...payload, datetime: measuredAt } } });

test("queued readings are charted like server readings; rejected ones are not", () => {
  const temperature = queue(entryPayload.temperature(19, "C", null), "2026-11-02T12:00:00.000Z");
  const fg = queue(entryPayload.gravity(1.002, null, { readingRole: "FG", source: "measured" }), "2026-11-05T12:00:00.000Z");
  const rejected = withDelivery(queue(entryPayload.gravity(1.05, null), "2026-11-03T12:00:00.000Z"), { status: "terminal_failure" });

  const entries = brewChartEntries(brew, [temperature, fg, rejected]);
  assert.deepEqual(buildManualBrewChartData(entries), [
    { date: "2026-11-01T12:00:00.000Z", gravity: 1.1 },
    { date: "2026-11-02T12:00:00.000Z", temperature: 19 },
    { date: "2026-11-05T12:00:00.000Z", gravity: 1.002 }
  ]);

  const data = brewChartData(brew, [temperature, fg, rejected]);
  assert.deepEqual(data.series.find((item) => item.metric === "temperature"), {
    metric: "temperature", samples: [{ date: "2026-11-02T12:00:00.000Z", value: 19 }], unit: "°C"
  });
  assert.deepEqual(data.markers, [
    { kind: "og", date: "2026-11-01T12:00:00.000Z" },
    { kind: "fg", date: "2026-11-05T12:00:00.000Z" }
  ]);
  // A record already on the server is charted once.
  const synced = { ...brew, entries: [og, { ...og, id: fg.clientEntryId, datetime: fg.measuredAt, gravity: 1.002, data: { readingRole: "FG", source: "measured" } }] } as unknown as BrewResponse;
  assert.equal(brewChartData(synced, [fg]).series[0].samples.length, 2);
});

test("gravity follows the brew's unit", () => {
  const data = brewChartData({ ...brew, gravity_unit_preference: "BRIX" } as BrewResponse, []);
  assert.equal(data.series[0].unit, "°Bx");
  assert.ok(data.series[0].samples[0].value > 23);
});
