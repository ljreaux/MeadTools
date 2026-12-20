import type { BrewReminder, NutrientReminderTag } from "./reminder-logic";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** One-tap choices for an addition's day, counted from now. */
export const QUICK_DAYS = [1, 2, 3, 7] as const;

/**
 * Default timing in hours, counted from when the brew moved to Primary. Only
 * 3 and 4 additions have a default; for other counts the brewer picks each day.
 */
const DEFAULT_HOURS: Record<number, readonly number[]> = {
  3: [24, 48, 72],
  4: [24, 48, 72, 7 * 24]
};

export function hasDefaultNutrientTimes(total: number) {
  return total in DEFAULT_HOURS;
}

/** A planned nutrient addition, as the planned additions list gives it. */
export type NutrientRowLike = {
  index: number;
  status: "available" | "logged" | "queued";
  components?: readonly { name: string; amount: number; unit: string }[];
};

/** One addition on the nutrient reminder form. */
export type NutrientDraft = {
  tag: NutrientReminderTag;
  components: readonly { name: string; amount: number; unit: string }[];
  /** Null until the brewer picks a time: no default, or the default has passed. */
  at: Date | null;
  /** Off when the brewer doesn't want a reminder for this addition. */
  include: boolean;
};

/** The planned nutrient rows of a brew's planned additions. */
export function nutrientRows<T extends { id: string; source?: string; meta?: Record<string, unknown> | null }>(
  rows: readonly T[]
) {
  return rows.filter((row) => row.source === "recipe_nutrient" && typeof row.meta?.nutrientAdditionIndex === "number");
}

/**
 * The form's starting point: one entry per addition not yet logged. An
 * existing reminder keeps its time; otherwise 3 and 4 additions get the
 * default schedule from `anchor`. A time already past is left for the
 * brewer to pick.
 */
export function nutrientDrafts(args: {
  rows: readonly NutrientRowLike[];
  anchor: Date;
  now: Date;
  existing?: readonly BrewReminder[];
}): NutrientDraft[] {
  const total = args.rows.length;
  const defaults = DEFAULT_HOURS[total];
  return args.rows
    .filter((row) => row.status === "available")
    .map((row) => {
      const hours = defaults?.[row.index - 1];
      const existing = args.existing?.find((reminder) => reminder.nutrient?.index === row.index);
      const fromDefault = hours === undefined ? null : new Date(args.anchor.getTime() + hours * HOUR_MS);
      const at = existing?.at ?? fromDefault;
      return {
        tag: { index: row.index, total },
        components: row.components ?? [],
        at: at && at.getTime() > args.now.getTime() ? at : null,
        include: existing !== undefined || !args.existing?.length
      };
    });
}

/** A quick choice: the same time of day, `days` from now. */
export function daysFromNow(now: Date, days: number) {
  return new Date(now.getTime() + days * DAY_MS);
}

/**
 * Nutrient reminders to cancel: their addition was logged (or queued), or
 * the recipe's plan changed so the addition no longer matches.
 */
export function staleNutrientReminderIds(
  reminders: readonly BrewReminder[],
  rows: readonly NutrientRowLike[]
): string[] {
  return reminders
    .filter((reminder) => {
      const tag = reminder.nutrient;
      if (!tag) return false;
      const row = rows.find((item) => item.index === tag.index);
      return !row || row.status !== "available" || tag.total !== rows.length;
    })
    .map((reminder) => reminder.id);
}

type StageEntryLike = { type: string; datetime?: string | null; data?: unknown };
type StageRecordLike = {
  measuredAt: string;
  request: { type: string; stage_to?: string };
  delivery: { status: string };
};

/**
 * When the brew last moved to Primary: the latest such stage change, saved or
 * still queued. Nutrient timing counts from here.
 */
export function primaryStartedAt(
  entries: readonly StageEntryLike[],
  records: readonly StageRecordLike[]
): Date | null {
  const times = [
    ...entries
      .filter((entry) => entry.type === "STAGE_CHANGE" && (entry.data as { to?: unknown } | null)?.to === "PRIMARY")
      .map((entry) => entry.datetime),
    ...records
      .filter((record) =>
        record.request.type === "STAGE_CHANGE" &&
        record.request.stage_to === "PRIMARY" &&
        record.delivery.status !== "terminal_failure"
      )
      .map((record) => record.measuredAt)
  ]
    .map((value) => (value ? Date.parse(value) : Number.NaN))
    .filter((value) => Number.isFinite(value));
  return times.length ? new Date(Math.max(...times)) : null;
}
