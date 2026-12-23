import type {
  BrewAdditionData,
  BrewPackagingData,
  BrewVolumeData,
  GravityPayloadOptions
} from "./entry-payload";
import type { BrewStage } from "./projection";

/**
 * Reading a stored entry's free-form `data`, shared by the server, the web and
 * Mobile. The fields are the ones `entryPayload` writes. Every one is optional
 * because older entries may lack it, so check a value before using it.
 */
export type BrewEntryData = Partial<
  Omit<GravityPayloadOptions, "source"> &
    Omit<BrewAdditionData, "source"> &
    BrewVolumeData &
    BrewPackagingData
> & {
  source?: GravityPayloadOptions["source"] | BrewAdditionData["source"];
  ph?: number;
  from?: BrewStage;
  to?: BrewStage;
};

type WithData = { data?: unknown };

/** An entry's data, or an empty object when it has none. */
export function brewEntryData(entry: WithData | null | undefined): BrewEntryData {
  const data = entry?.data;
  return data !== null && typeof data === "object" && !Array.isArray(data) ? (data as BrewEntryData) : {};
}

/** Rows kept out of the timeline, such as image attachments and ABV estimates. */
export function isHiddenEntry(entry: WithData) {
  return Boolean(brewEntryData(entry).hidden);
}

/**
 * Rows the server adds for its own calculations (the ABV estimate, the
 * nutrient basis gravity) and hidden rows. They are not readings the brewer
 * took.
 */
export function isSystemEntry(entry: WithData) {
  const { source } = brewEntryData(entry);
  return isHiddenEntry(entry) || source === "abv_estimate" || source === "nutrient_basis";
}

/** A gravity that counts as one of the brew's readings. */
export function isGravityReading<T extends WithData & { gravity?: number | null }>(
  entry: T
): entry is T & { gravity: number } {
  return typeof entry.gravity === "number" && Number.isFinite(entry.gravity) &&
    !isHiddenEntry(entry) && brewEntryData(entry).source !== "nutrient_basis";
}

/** A time in milliseconds; missing and unreadable dates count as the oldest. */
export function entryTime(value?: string | Date | null) {
  if (!value) return 0;
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

/** The newest entries first, by when they happened, else when they were created. */
export function newestFirst<
  T extends { datetime?: string | Date | null; createdAt?: string | Date | null }
>(items: readonly T[]) {
  return [...items].sort(
    (a, b) => entryTime(b.datetime ?? b.createdAt) - entryTime(a.datetime ?? a.createdAt)
  );
}

/** The brew's latest gravity reading. */
export function latestGravityReading<
  T extends WithData & { gravity?: number | null; datetime?: string | Date | null }
>(entries: readonly T[]) {
  return newestFirst(entries.filter(isGravityReading))[0] ?? null;
}

/**
 * The reading logged as the brew's OG. When several were logged, the latest
 * one is the brew's OG, as in `buildBrewRecipeStageData`.
 */
export function originalGravityReading<
  T extends WithData & { type: string; gravity?: number | null; datetime?: string | Date | null }
>(entries: readonly T[]) {
  return newestFirst(
    entries.filter(
      (entry): entry is T & { gravity: number } =>
        entry.type === "GRAVITY" && isGravityReading(entry) && brewEntryData(entry).readingRole === "OG"
    )
  )[0] ?? null;
}
