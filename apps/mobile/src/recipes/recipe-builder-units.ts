import type { RecipeUnitDefaults, VolumeUnit, WeightUnit } from "@meadtools/recipe-builder";

/** The recipe-wide units the web builder offers. */
export const DEFAULT_WEIGHT_UNITS = ["lb", "kg"] as const satisfies readonly WeightUnit[];
export const DEFAULT_VOLUME_UNITS = ["gal", "L"] as const satisfies readonly VolumeUnit[];

/** Units an ingredient line can use, in the web builder's order. */
export const LINE_WEIGHT_UNITS = ["lb", "oz", "kg", "g"] as const satisfies readonly WeightUnit[];
export const LINE_VOLUME_UNITS = [
  "gal",
  "qt",
  "pt",
  "fl_oz",
  "L",
  "mL",
  "imp_gal",
  "imp_qt",
  "imp_pt",
  "imp_fl_oz"
] as const satisfies readonly VolumeUnit[];

/**
 * A new recipe's units from the device's measurement system: metric gets
 * kilograms and litres; US and UK get pounds and US gallons, as the web
 * builder offers no imperial default.
 */
export function builderUnitDefaults(measurementSystem: string | null | undefined): RecipeUnitDefaults {
  return measurementSystem === "metric" ? { weight: "kg", volume: "L" } : { weight: "lb", volume: "gal" };
}
