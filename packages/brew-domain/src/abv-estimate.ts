import { calcABV } from "@meadtools/core/gravity";

import { brewEntryData, entryTime, isHiddenEntry } from "./entry-data";
import type { BrewAbvEstimateData } from "./entry-payload";
import { buildBrewRecipeStageData } from "./recipe-stage";

/**
 * When a brew's estimated ABV changes and what it becomes. The server stores
 * each estimate as a hidden entry, which the timeline charts read.
 */

type EstimateEntry = {
  id: string;
  datetime: Date;
  type: string;
  title: string | null;
  note: string | null;
  gravity: number | null;
  data: unknown;
};

export type AbvEstimate = {
  /** The entry that changed the estimate happened then. */
  datetime: Date;
  estimate: BrewAbvEstimateData;
};

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** Whether logging, editing or removing an entry changes the estimated ABV. */
export function changesAbvEstimate(entry: { type: string; data?: unknown }) {
  const data = brewEntryData(entry);
  if (data.source === "abv_estimate") return false;
  if (entry.type === "VOLUME") return true;
  if (entry.type === "ADDITION") return data.kind === "INGREDIENT" && data.meta?.stage === "SECONDARY";
  if (entry.type !== "GRAVITY") return false;
  return data.readingRole === "OG" ||
    (data.readingRole === "FG" && (data.source ?? "measured") === "measured");
}

/** Every estimate for a brew, given its entries oldest first (then by id). */
export function abvEstimates({
  entries,
  recipeSnapshot,
  currentVolumeLiters: recordedVolumeLiters,
  latestGravity
}: {
  entries: readonly EstimateEntry[];
  recipeSnapshot: Parameters<typeof buildBrewRecipeStageData>[0]["recipeSnapshot"];
  currentVolumeLiters: number | null;
  latestGravity: number | null;
}): AbvEstimate[] {
  const visible = entries.filter((entry) => !isHiddenEntry(entry));
  const estimates: AbvEstimate[] = [];

  for (const event of visible.filter(changesAbvEstimate)) {
    if (event.type === "GRAVITY" && brewEntryData(event).readingRole === "OG" && finite(event.gravity)) {
      estimates.push({
        datetime: event.datetime,
        estimate: {
          abv: 0,
          og: event.gravity,
          fg: null,
          ogEntryId: event.id,
          fgEntryId: null,
          eventEntryId: event.id,
          eventType: event.type
        }
      });
      continue;
    }

    const eventTime = entryTime(event.datetime);
    const throughEvent = visible.filter((entry) => {
      const time = entryTime(entry.datetime);
      return time < eventTime || (time === eventTime && entry.id <= event.id);
    });
    const loggedVolumeLiters = throughEvent
      .filter((entry) => entry.type === "VOLUME")
      .map((entry) => brewEntryData(entry).liters)
      .filter((liters): liters is number => finite(liters) && liters > 0)
      .at(-1);
    const currentVolumeLiters = loggedVolumeLiters ?? recordedVolumeLiters;

    const { originalGravity, finalGravity, currentAbv } = buildBrewRecipeStageData({
      recipeSnapshot,
      currentVolumeLiters,
      latestGravity,
      entries: throughEvent.map((entry) => ({ ...entry, datetime: entry.datetime.toISOString() }))
    }).actual;
    if (!originalGravity) continue;
    const abv = finite(currentAbv)
      ? currentAbv
      : finite(finalGravity?.gravity)
        ? calcABV(originalGravity.gravity, finalGravity.gravity)
        : null;
    if (!finite(abv)) continue;

    estimates.push({
      datetime: event.datetime,
      estimate: {
        abv: Math.max(Math.round(abv * 1000) / 1000, 0),
        og: originalGravity.gravity,
        fg: finalGravity?.gravity ?? null,
        ogEntryId: originalGravity.entryId,
        fgEntryId: finalGravity?.entryId ?? null,
        eventEntryId: event.id,
        eventType: event.type,
        currentVolumeLiters
      }
    });
  }
  return estimates;
}
