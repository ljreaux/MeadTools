import { refractometerCorrectedSg, toBrix, toSG } from "@meadtools/core/gravity";

import type { GravityEntryDisplayData, GravityEntryUnit } from "./entry-payload";

/**
 * Turning a typed gravity into the SG that is saved, and what is saved beside
 * it so the entry can be shown and edited as it was typed. Used by the web and
 * Mobile entry forms.
 */
export type GravityReading = {
  enteredValue: number;
  unit: GravityEntryUnit;
  sg: number;
  /** Present only when a refractometer correction was applied. */
  correction: { factor: number; originalGravity: number } | null;
};

/** An OG a refractometer reading can be corrected from. */
export function hasUsableOriginalGravity(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 1;
}

/** Correction is offered only for a °Bx reading of a brew with a recorded OG. */
export function canCorrectRefractometer(unit: GravityEntryUnit, originalGravity: number | null | undefined) {
  return unit === "BRIX" && hasUsableOriginalGravity(originalGravity);
}

/** The reading in SG, or null when the value or a needed correction factor is not usable. */
export function readGravity(
  enteredValue: number,
  unit: GravityEntryUnit,
  correction?: { apply: boolean; factor: number | null; originalGravity: number | null | undefined }
): GravityReading | null {
  if (!Number.isFinite(enteredValue)) return null;
  if (unit === "SG") return { enteredValue, unit, sg: enteredValue, correction: null };

  const originalGravity = correction?.originalGravity;
  if (!correction?.apply || !hasUsableOriginalGravity(originalGravity)) {
    return { enteredValue, unit, sg: toSG(enteredValue), correction: null };
  }
  const { factor } = correction;
  if (factor === null || !Number.isFinite(factor) || factor <= 0) return null;
  return {
    enteredValue,
    unit,
    sg: refractometerCorrectedSg(toBrix(originalGravity), enteredValue, factor),
    correction: { factor, originalGravity }
  };
}

/** The `display` data saved with a reading. */
export function gravityReadingDisplay(reading: GravityReading): GravityEntryDisplayData {
  return {
    enteredValue: reading.enteredValue,
    enteredUnit: reading.unit,
    convertedGravity: reading.sg,
    refractometerCorrectionApplied: reading.correction !== null,
    correctionFactor: reading.correction?.factor,
    ogUsed: reading.correction?.originalGravity
  };
}
