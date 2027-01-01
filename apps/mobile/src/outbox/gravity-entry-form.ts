import {
  entryPayload,
  type GravityEntryUnit,
  type GravityReadingRole
} from "@meadtools/brew-domain/entry-payload";
import { gravityReadingDisplay, readGravity, type GravityReading } from "@meadtools/brew-domain/gravity-reading";
import { toBrix, toSG } from "@meadtools/core/gravity";

import type { EnqueueEntryInput } from "./entry-outbox-record";

/** Plausible manual reading ranges; they reject typos such as `1050`. */
export const GRAVITY_INPUT_RANGES = {
  SG: { min: 0.9, max: 1.3 },
  BRIX: { min: -5, max: 60 }
} as const satisfies Record<GravityEntryUnit, { min: number; max: number }>;

export type GravityInputError = "empty" | "invalid" | "range" | "factor";

export type GravityCorrection = {
  /** The user asked for refractometer correction. */
  apply: boolean;
  /** Correction factor as typed; the web default is `1`. */
  factorText: string;
  /** The brew's recorded original gravity, if any (see `originalGravityReading`). */
  originalGravity: number | null;
};

export type GravityInputResult = ({ ok: true } & GravityReading) | { ok: false; error: GravityInputError };

/**
 * Parses a decimal typed with either `.` or `,` as the separator, so both
 * English (`1.050`) and German (`1,050`) keypads work. Gravity readings never
 * use thousands separators, so a lone comma is always a decimal separator.
 */
/**
 * True while a number is still being typed: it ends with a decimal separator
 * ("1." or "1,"). Such text is treated like an empty field, so the form shows
 * no error mid-typing but refuses to save a truncated reading as 1.000.
 */
export function isIncompleteDecimal(text: string): boolean {
  return /^-?\d*[.,]$/.test(text.trim().replace(/\s+/g, "").replace("−", "-"));
}

export function parseDecimalInput(text: string): number | null {
  const normalized = text.trim().replace(/\s+/g, "").replace("−", "-");
  if (!normalized) return null;
  if (normalized.includes(".") && normalized.includes(",")) return null;
  const decimal = normalized.replace(",", ".");
  if (!/^-?(\d+(\.\d+)?|\.\d+)$/.test(decimal)) return null;
  const value = Number(decimal);
  return Number.isFinite(value) ? value : null;
}

/** Checks typed text and converts it to SG with the shared `readGravity`. */
export function validateGravityInput(
  text: string,
  unit: GravityEntryUnit,
  correction?: GravityCorrection
): GravityInputResult {
  if (!text.trim() || isIncompleteDecimal(text)) return { ok: false, error: "empty" };
  const enteredValue = parseDecimalInput(text);
  if (enteredValue === null) return { ok: false, error: "invalid" };
  const range = GRAVITY_INPUT_RANGES[unit];
  if (enteredValue < range.min || enteredValue > range.max) {
    return { ok: false, error: "range" };
  }
  const reading = readGravity(enteredValue, unit, correction && {
    apply: correction.apply,
    factor: parseDecimalInput(correction.factorText),
    originalGravity: correction.originalGravity
  });
  // The value is a number in range, so only the correction factor can be unusable.
  return reading ? { ok: true, ...reading } : { ok: false, error: "factor" };
}

/**
 * Converts the typed value when the user switches units, matching the web
 * dialog's rounding. Returns the text unchanged when it is not a number.
 */
export function convertGravityText(
  text: string,
  from: GravityEntryUnit,
  to: GravityEntryUnit
): string {
  if (from === to) return text;
  const value = parseDecimalInput(text);
  if (value === null) return text;
  return to === "BRIX" ? toBrix(value).toFixed(2) : toSG(value).toFixed(3);
}

/**
 * Builds the outbox input for a measured reading with the same display
 * metadata the web app stores for the same input.
 */
export function buildGravityEnqueueInput({
  brewId,
  reading,
  role = "GENERAL",
  note,
  measuredAt
}: {
  brewId: string;
  reading: GravityReading;
  role?: GravityReadingRole;
  note: string;
  measuredAt: Date;
}): EnqueueEntryInput {
  const payload = entryPayload.gravity(reading.sg, note.trim() || null, {
    readingRole: role,
    source: "measured",
    datetime: measuredAt.toISOString(),
    display: gravityReadingDisplay(reading)
  });
  return { brewId, payload: { ...payload, datetime: measuredAt.toISOString() } };
}
