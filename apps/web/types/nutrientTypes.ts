/** Catalog types for the yeast list and nutrient presets. */
import type {
  NutrientPresetResponse,
  YeastBrandResponse,
  YeastNitrogenRequirementResponse,
  YeastResponse
} from "@meadtools/api-contract/contracts";

export type YeastBrand = YeastBrandResponse;

export type NitrogenRequirement = YeastNitrogenRequirementResponse;

// Yeast data model (for each yeast)
export type Yeast = YeastResponse;

export type NutrientPreset = NutrientPresetResponse;
