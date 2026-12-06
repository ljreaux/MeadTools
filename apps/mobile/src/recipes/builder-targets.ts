import { calcABV, calcOG } from "@meadtools/core/gravity";
import { parseNumber } from "@meadtools/core/numeric";

import { calculatorInputText, readCalculatorNumber } from "../tools/calculator-input";

/** How a target gravity is typed in the builder's target forms. */
export type TargetUnit = "SG" | "ABV";
export const TARGET_UNITS = ["SG", "ABV"] as const satisfies readonly TargetUnit[];

/** Fermentation alone cannot pass this OG; ABV targets stop where it would. */
const MAX_TARGET_OG = 1.3;

function safe(calculate: () => number) {
  try {
    const value = calculate();
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

/** The recipe's estimated FG, or null while it is not a number. */
export function estimatedFg(fg: string) {
  const value = parseNumber(fg);
  return Number.isFinite(value) ? value : null;
}

/**
 * The OG a target means: an SG as typed, or the OG that ferments to the
 * typed ABV at the recipe's estimated FG. Null until it is a number.
 */
export function targetOg(text: string, unit: TargetUnit, fg: string): number | null {
  const value = readCalculatorNumber(text);
  if (value === null) return null;
  if (unit === "SG") return value;
  const finalGravity = estimatedFg(fg);
  return finalGravity === null ? null : safe(() => calcOG(value, finalGravity));
}

/** The highest ABV a target can ask for at the recipe's estimated FG. */
export function maxTargetAbv(fg: string, maxOg = MAX_TARGET_OG): number | null {
  const finalGravity = estimatedFg(fg);
  return finalGravity === null ? null : safe(() => calcABV(Math.min(maxOg, MAX_TARGET_OG), finalGravity));
}

/** True when a typed ABV target is negative, not a number, or above `maxTargetAbv`. */
export function abvTargetOutOfRange(text: string, fg: string, maxOg = MAX_TARGET_OG) {
  if (text.trim() === "") return false;
  const value = readCalculatorNumber(text);
  const max = maxTargetAbv(fg, maxOg);
  if (max === null) return false;
  return value === null || value < 0 || value > max;
}

/**
 * The typed target in the other unit (3 places for SG, 2 for ABV), as the
 * web form converts it. Text that is not a number stays as typed.
 */
export function convertTargetText(locale: string, text: string, from: TargetUnit, to: TargetUnit, fg: string) {
  if (from === to) return text;
  const value = readCalculatorNumber(text);
  const finalGravity = estimatedFg(fg);
  if (value === null || finalGravity === null) return text;
  const converted = safe(() => (to === "ABV" ? calcABV(value, finalGravity) : calcOG(value, finalGravity)));
  return converted === null ? text : calculatorInputText(locale, Number(converted.toFixed(to === "ABV" ? 2 : 3)), 3);
}
