import type { BrewStage } from "@meadtools/brew-domain";
import { buildBrewRecipeStageData, type BrewStageEntryInput } from "@meadtools/brew-domain/recipe-stage";
import { buildStageContext } from "@meadtools/brew-domain/stage-context";
import type { StageContext, TrackerStage } from "@meadtools/brew-domain/stage-flow";

import type { BrewEntryOutboxRecord, EnqueueEntryInput } from "./entry-outbox-record";

type StageEntryLike = {
  id: string;
  type: string;
  datetime?: string | null;
  title?: string | null;
  note?: string | null;
  gravity: number | null;
  data: unknown;
};

export type StageBrewLike = {
  stage: BrewStage;
  recipe_id: number | null;
  current_volume_liters: number | null;
  latest_gravity?: number | null;
  recipe_snapshot?: Parameters<typeof buildBrewRecipeStageData>[0]["recipeSnapshot"];
  entries: readonly StageEntryLike[];
};

/** Queued stage changes that may still apply, oldest first. */
function pendingStageChanges(records: readonly BrewEntryOutboxRecord[]) {
  return records.filter(
    (record) =>
      record.request.type === "STAGE_CHANGE" &&
      record.delivery.status !== "terminal_failure" &&
      record.delivery.status !== "synchronized"
  );
}

/**
 * The stage the brew will be in once queued changes sync: the latest
 * deliverable queued change, or the server's stage. A new change is queued
 * with this as its expected stage, so chained offline moves apply in order.
 */
export function effectiveStage(
  serverStage: BrewStage,
  records: readonly BrewEntryOutboxRecord[]
): BrewStage {
  const pending = pendingStageChanges(records);
  return (pending.at(-1)?.request.stage_to as BrewStage | undefined) ?? serverStage;
}

/** True when a queued stage change has not synchronized yet. */
export function hasPendingStageChange(records: readonly BrewEntryOutboxRecord[]) {
  return pendingStageChanges(records).length > 0;
}

/**
 * The stage at a given time, for labelling queued rows: the latest
 * deliverable queued change at or before `time`, otherwise `fallback`.
 */
export function stageAt(
  time: string,
  fallback: BrewStage | null,
  records: readonly BrewEntryOutboxRecord[]
): BrewStage | null {
  const at = Date.parse(time);
  let stage = fallback;
  for (const record of pendingStageChanges(records)) {
    if (Date.parse(record.measuredAt) <= at) stage = record.request.stage_to as BrewStage;
  }
  return stage;
}

function positive(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/** Records that still count: not rejected by the server. */
function deliverable(records: readonly BrewEntryOutboxRecord[]) {
  return records.filter((record) => record.delivery.status !== "terminal_failure");
}

/**
 * The brew's entries plus the ones queued on this device that the server
 * does not have yet, so offline work counts like the web would count it once
 * synchronized. Rejected entries are left out.
 */
export function brewStageEntries(
  brew: Pick<StageBrewLike, "entries">,
  records: readonly BrewEntryOutboxRecord[]
): BrewStageEntryInput[] {
  const serverIds = new Set(brew.entries.map((entry) => entry.id));
  const queued = deliverable(records)
    .filter((record) => !serverIds.has(record.clientEntryId))
    .map(({ request }) => ({
      id: request.client_entry_id,
      datetime: request.datetime,
      type: request.type,
      title: request.title ?? null,
      note: request.note ?? null,
      gravity: request.gravity ?? null,
      data: request.data
    }));
  const server = brew.entries.map((entry) => ({
    id: entry.id,
    datetime: entry.datetime ?? undefined,
    type: entry.type,
    title: entry.title ?? null,
    note: entry.note ?? null,
    gravity: entry.gravity,
    data: entry.data
  }));
  return [...server, ...queued];
}

/** The latest volume queued on this device, if any. */
function queuedVolumeLiters(records: readonly BrewEntryOutboxRecord[]) {
  let latest: { time: number; liters: number } | null = null;
  for (const record of deliverable(records)) {
    if (record.request.type !== "VOLUME") continue;
    const liters = (record.request.data as { liters?: unknown } | null | undefined)?.liters;
    const time = Date.parse(record.measuredAt);
    if (positive(liters) && (!latest || time >= latest.time)) latest = { time, liters };
  }
  return latest?.liters ?? null;
}

/**
 * The brew's recipe stage data and shared stage facts, like the web tracker,
 * counting readings, additions and volumes queued on this device so offline
 * work clears warnings and unblocks a move.
 */
export function brewStageState(brew: StageBrewLike, records: readonly BrewEntryOutboxRecord[]) {
  const entries = brewStageEntries(brew, records);
  // Recipe amounts keep using the server's volume, as on the web; a queued
  // volume only counts as "recorded" for warnings and prerequisites.
  const recipe = buildBrewRecipeStageData({
    recipeSnapshot: brew.recipe_snapshot ?? null,
    currentVolumeLiters: brew.current_volume_liters,
    latestGravity: brew.latest_gravity ?? null,
    entries
  });
  const context = buildStageContext({
    hasRecipeLinked: brew.recipe_id !== null,
    recipe: { ...recipe.planned, actual: recipe.actual, recipeData: recipe.recipeData },
    entries,
    currentVolumeLiters: positive(brew.current_volume_liters)
      ? brew.current_volume_liters
      : queuedVolumeLiters(records)
  });
  return { entries, recipe, context };
}

/** The shared stage facts for a brew (see `brewStageState`). */
export function stageContextFor(brew: StageBrewLike, records: readonly BrewEntryOutboxRecord[]): StageContext {
  return brewStageState(brew, records).context;
}

/** A queued stage change that only applies while the brew is still in `from`. */
export function buildStageChangeInput({
  brewId,
  to,
  from,
  measuredAt
}: {
  brewId: string;
  to: TrackerStage;
  from: BrewStage;
  measuredAt: Date;
}): EnqueueEntryInput {
  const datetime = measuredAt.toISOString();
  return {
    brewId,
    payload: { type: "STAGE_CHANGE", stage_to: to, expected_stage: from, datetime }
  };
}
