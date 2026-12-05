import {
  applyNutrientAction,
  syncNutrientAutoFields,
  type NutrientAction,
  type NutrientData
} from "@meadtools/core/nutrients";

/** One nutrient edit with the automatic fields filled in again, as on the web. */
export const nextNutrientData = (current: NutrientData, action: NutrientAction) =>
  syncNutrientAutoFields(applyNutrientAction(current, action));
