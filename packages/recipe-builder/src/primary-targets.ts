import { toSG } from "@meadtools/core/gravity";
import { parseNumber } from "@meadtools/core/numeric";
import { VOLUME_TO_L } from "@meadtools/core/recipe";

import type { IngredientLine } from "./types";

/**
 * Helpers for the "Set primary targets" form, shared by the web builder and
 * Mobile: the current sugar ratios of the primary fermentables, normalizing
 * edited ratios, and the highest OG those ratios can reach.
 */

export type PrimaryRatioDraft = {
  lineId: string;
  /** The line's name, or "" when it has none (the app shows a placeholder). */
  name: string;
  /** Percentage as typed, for example "25". */
  pct: string;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

/** The primary lines the targets form rescales: primary and not water. */
export function primaryTargetLines(ingredients: readonly IngredientLine[]) {
  return ingredients.filter((line) => !line.secondary && line.category !== "water");
}

// Sugar contribution proxy: gravity points × litres (the constant cancels in ratios).
function sugarContribution(volumeL: number, sg: number) {
  return Math.max(0, (sg - 1) * volumeL);
}

/**
 * Each primary fermentable's share of the sugar, in percent. Falls back to an
 * equal split when no line contributes sugar yet; lines with no sugar are
 * listed last at 0% so the form keeps them.
 */
export function currentPrimaryRatios(
  ingredients: readonly IngredientLine[]
): PrimaryRatioDraft[] {
  const lines = primaryTargetLines(ingredients);
  const fermentables = lines
    .map((line) => ({
      lineId: line.lineId,
      name: line.name,
      contrib: sugarContribution(
        parseNumber(line.amounts.volume.value) * VOLUME_TO_L[line.amounts.volume.unit],
        toSG(parseNumber(line.brix))
      )
    }))
    .filter((item) => Number.isFinite(item.contrib) && item.contrib > 0);
  const total = fermentables.reduce((sum, item) => sum + item.contrib, 0);

  if (!Number.isFinite(total) || total <= 0 || fermentables.length === 0) {
    const equal = lines.length > 0 ? String(round2(100 / lines.length)) : "0";
    return lines.map((line) => ({ lineId: line.lineId, name: line.name, pct: equal }));
  }

  const drafts = fermentables.map((item) => ({
    lineId: item.lineId,
    name: item.name,
    pct: String(round2((item.contrib / total) * 100))
  }));
  const zeroes = lines
    .filter((line) => !drafts.some((draft) => draft.lineId === line.lineId))
    .map((line) => ({ lineId: line.lineId, name: line.name, pct: "0" }));
  return [...drafts, ...zeroes];
}

export function sumRatios(ratios: readonly PrimaryRatioDraft[]) {
  return ratios.reduce((sum, ratio) => sum + (parseNumber(ratio.pct) || 0), 0);
}

/**
 * Scales the ratios to total 100%, rounded to 2 places; rounding drift goes to
 * the last line. Returns the same array when the total is not positive.
 */
export function normalizeRatios(ratios: PrimaryRatioDraft[]): PrimaryRatioDraft[] {
  const total = sumRatios(ratios);
  if (!Number.isFinite(total) || total <= 0) return ratios;

  const scaled = ratios.map((ratio) => ({
    ...ratio,
    pct: String(round2((parseNumber(ratio.pct) / total) * 100))
  }));
  const drift = round2(100 - scaled.reduce((sum, ratio) => sum + parseNumber(ratio.pct), 0));
  if (scaled.length > 0 && Math.abs(drift) > 0) {
    const last = scaled[scaled.length - 1]!;
    scaled[scaled.length - 1] = { ...last, pct: String(round2(parseNumber(last.pct) + drift)) };
  }
  return scaled;
}

export type PrimaryOgBounds =
  | { minOg: 1; maxOg: number; reason: null }
  | { minOg: 1; maxOg: 1; reason: "non-fermentable" }
  | { minOg: 1; maxOg: number; reason: "no-ratios" | "bad-sg" | "bad-gp" | "bad-k" };

/**
 * The highest OG reachable with these ratios (all-fermentable, no water).
 * `maxOg` is NaN when it cannot be computed; `reason` says why.
 */
export function primaryOgBounds(
  ingredients: readonly IngredientLine[],
  ratios: readonly PrimaryRatioDraft[]
): PrimaryOgBounds {
  const sgById = new Map<string, number>();
  primaryTargetLines(ingredients).forEach((line) => {
    sgById.set(line.lineId, toSG(parseNumber(line.brix)));
  });

  const pctSum = ratios.reduce((sum, ratio) => {
    const pct = parseNumber(ratio.pct);
    return sum + (Number.isFinite(pct) && pct > 0 ? pct : 0);
  }, 0);
  if (!Number.isFinite(pctSum) || pctSum <= 0) {
    return { minOg: 1, maxOg: NaN, reason: "no-ratios" };
  }

  // K = Σ (rᵢ / gravity points per litre ᵢ)
  let k = 0;
  for (const ratio of ratios) {
    const pct = parseNumber(ratio.pct);
    if (!Number.isFinite(pct) || pct <= 0) continue;

    const sg = sgById.get(ratio.lineId);
    if (sg === undefined || !Number.isFinite(sg)) return { minOg: 1, maxOg: NaN, reason: "bad-sg" };
    if (sg <= 1) return { minOg: 1, maxOg: 1, reason: "non-fermentable" };

    const gpPerL = (sg - 1) * 1000;
    if (!Number.isFinite(gpPerL) || gpPerL <= 0) return { minOg: 1, maxOg: NaN, reason: "bad-gp" };
    k += pct / pctSum / gpPerL;
  }

  if (!Number.isFinite(k) || k <= 0) return { minOg: 1, maxOg: NaN, reason: "bad-k" };
  return { minOg: 1, maxOg: 1 + 1 / (1000 * k), reason: null };
}
