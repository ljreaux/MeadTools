import type { NitrogenRequirement } from "@meadtools/core/nutrients";
import { WEIGHT_TO_KG, type WeightUnit } from "@meadtools/core/recipe";

/** Counts need an explicit packet weight. Older gram-only entries omitted the unit. */
export function loggedYeastAmountG(
  addition?: { amount: number | null; unit: string | null; meta?: Record<string, unknown> | null } | null,
): number | null {
  if (
    !addition ||
    typeof addition.amount !== "number" ||
    !Number.isFinite(addition.amount) ||
    addition.amount < 0
  ) return null;
  const unit = addition.unit || "g";
  if (unit === "units") {
    const packetWeightG = addition.meta?.packetWeightG;
    if (
      typeof packetWeightG !== "number" ||
      !Number.isFinite(packetWeightG) ||
      packetWeightG <= 0
    ) return null;
    const grams = addition.amount * packetWeightG;
    return Number.isFinite(grams) ? grams : null;
  }
  if (unit === "g") return addition.amount;
  const factor = unit === "mg" ? 0.000001
    : unit === "lbs" ? WEIGHT_TO_KG.lb
    : Object.hasOwn(WEIGHT_TO_KG, unit) ? WEIGHT_TO_KG[unit as WeightUnit]
    : null;
  return factor == null ? null : addition.amount * factor * 1000;
}

/**
 * Logging a yeast pitch, shared by the web's Log yeast dialog and Mobile. A
 * pitch is an ADDITION of kind YEAST: `recipe_yeast` when it matches the
 * recipe's yeast, otherwise `manual_yeast`.
 */

export const NITROGEN_REQUIREMENTS = ["Very Low", "Low", "Medium", "High", "Very High"] as const satisfies readonly NitrogenRequirement[];

/** A known nitrogen requirement, or "Low" (the web's default). */
export function normalizeNitrogenRequirement(value?: string | null): NitrogenRequirement {
  return (NITROGEN_REQUIREMENTS as readonly string[]).includes(value ?? "") ? (value as NitrogenRequirement) : "Low";
}

/** The brand the web shows when a yeast has none. It is never saved. */
export const OTHER_YEAST_BRAND = "Other";

export function yeastDisplayName(brand: string, strain: string) {
  return [brand, strain].map((part) => part.trim()).filter(Boolean).join(" ");
}

export type PlannedYeastLike = {
  brand: string;
  strain: string;
  yeastId: number | null;
  nitrogenRequirement?: string | null;
  plannedAmountG: number | null;
};

export type YeastPitchUnit = "g" | "units";

export type YeastPitch = {
  /** The recipe's yeast, or null when logging a different yeast. */
  planned: PlannedYeastLike | null;
  /** "Other" or empty for no brand. */
  brand: string;
  strain: string;
  /** The catalog yeast, when one was picked. */
  yeastId: number | null;
  nitrogenRequirement: NitrogenRequirement;
  amount?: number;
  unit: YeastPitchUnit;
  /** Grams per packet, needed when `unit` is "units". */
  packetWeightG?: number;
  note?: string;
  datetime?: string;
  /** Logging a different yeast on purpose: always `manual_yeast`. */
  manual?: boolean;
};

/** The name a pitch is saved under: brand and strain, leaving out "Other". */
export function yeastPitchName(pitch: Pick<YeastPitch, "brand" | "strain">) {
  return yeastDisplayName(pitch.brand === OTHER_YEAST_BRAND ? "" : pitch.brand, pitch.strain).trim();
}

/** A count of packets needs a packet weight that gives a positive total weight. */
export function hasValidPacketWeight(pitch: Pick<YeastPitch, "amount" | "unit" | "packetWeightG">) {
  if (pitch.unit !== "units") return true;
  return (loggedYeastAmountG({
    amount: pitch.amount ?? null,
    unit: "units",
    meta: { packetWeightG: pitch.packetWeightG }
  }) ?? 0) > 0;
}

/** Whether the pitch is the recipe's yeast (same catalog yeast, or same brand and strain). */
export function yeastMatchesPlanned(pitch: Pick<YeastPitch, "planned" | "brand" | "strain" | "yeastId">) {
  const { planned } = pitch;
  return planned != null && (
    (pitch.yeastId != null && pitch.yeastId === planned.yeastId) ||
    (pitch.brand === planned.brand && pitch.strain.trim() === planned.strain)
  );
}

/**
 * The addition the web saves for a pitch (without stock deduction). Returns
 * null when the pitch has no name or a count of packets has no usable weight.
 */
export function yeastPitchAddition(pitch: YeastPitch) {
  const name = yeastPitchName(pitch);
  if (!name || !hasValidPacketWeight(pitch)) return null;
  const { planned } = pitch;
  return {
    name,
    amount: typeof pitch.amount === "number" && Number.isFinite(pitch.amount) ? pitch.amount : undefined,
    unit: pitch.unit,
    note: pitch.note?.trim() || undefined,
    datetime: pitch.datetime,
    kind: "YEAST" as const,
    source: !pitch.manual && yeastMatchesPlanned(pitch) ? ("recipe_yeast" as const) : ("manual_yeast" as const),
    meta: {
      packetWeightG: pitch.unit === "units" ? pitch.packetWeightG : undefined,
      yeastId: pitch.yeastId ?? null,
      brand: pitch.brand === OTHER_YEAST_BRAND ? null : pitch.brand,
      strain: pitch.strain.trim(),
      nitrogenRequirement: pitch.nitrogenRequirement,
      plannedName: planned ? yeastDisplayName(planned.brand, planned.strain) : "",
      plannedAmount: planned?.plannedAmountG,
      plannedUnit: planned ? "g" : undefined,
      plannedYeastId: planned?.yeastId,
      plannedBrand: planned?.brand,
      plannedStrain: planned?.strain
    }
  };
}

type CatalogYeast = { id: number; brand: string; name: string; nitrogen_requirement?: string | null };

/**
 * The form's starting values: the recipe's yeast and planned grams, or an
 * empty manual yeast when logging a different one.
 */
export function yeastPitchDefaults(planned: PlannedYeastLike | null, catalog: readonly CatalogYeast[], manual: boolean) {
  const plannedYeast = planned == null ? null
    : planned.yeastId != null
      ? catalog.find((yeast) => yeast.id === planned.yeastId) ?? null
      : catalog.find((yeast) => yeast.brand === planned.brand && yeast.name === planned.strain) ?? null;
  return {
    // The recipe's own catalog ID still counts when the catalog has not loaded.
    yeastId: manual ? null : plannedYeast?.id ?? planned?.yeastId ?? null,
    brand: manual ? OTHER_YEAST_BRAND : planned?.brand || plannedYeast?.brand || OTHER_YEAST_BRAND,
    strain: manual ? "" : planned?.strain || plannedYeast?.name || "",
    amount: !manual && typeof planned?.plannedAmountG === "number" ? planned.plannedAmountG : undefined,
    unit: "g" as YeastPitchUnit,
    nitrogenRequirement: normalizeNitrogenRequirement(
      manual ? planned?.nitrogenRequirement : plannedYeast?.nitrogen_requirement ?? planned?.nitrogenRequirement
    )
  };
}
