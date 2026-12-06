import { nanoid } from "nanoid";
import {
  createBlankAdditiveLine,
  createBlankIngredientLine,
  createBlankNoteLine,
  createInitialRecipeData,
  type AdditiveLine,
  type IngredientLine,
  type IngredientLinePatch,
  type NoteLine,
  type RecipeData,
  type RecipeUnitDefaults
} from "@meadtools/recipe-builder";
import {
  isRecipeDataV2,
  getRecipeDataV2ValidationIssues
} from "@meadtools/schemas/recipe";
export const genLineId = () => nanoid(10);

/*
 * Recipe input types and blank data live in `@meadtools/recipe-builder`,
 * shared with Mobile; this module keeps the web's import path and generates
 * line ids with nanoid.
 */
export type {
  WeightUnit,
  VolumeUnit,
  NumericInputString,
  IngredientCatalogItem,
  AdditiveCatalogItem,
  IngredientRef,
  AmountInput,
  IngredientLineAmounts,
  IngredientLine,
  RecipeUnitDefaults,
  NormalizedIngredientLine,
  AdditiveLine,
  StabilizerType,
  Stabilizers,
  NoteLine,
  Notes,
  RecipeData
} from "@meadtools/recipe-builder";

export const blankIngredientLine = (
  defaults: RecipeUnitDefaults,
  patch?: IngredientLinePatch
): IngredientLine => createBlankIngredientLine(genLineId, defaults, patch);

export const blankAdditiveLine = (): AdditiveLine =>
  createBlankAdditiveLine(genLineId);

export const blankNoteLine = (): NoteLine => createBlankNoteLine(genLineId);

export const initialRecipeData = (
  defaults: RecipeUnitDefaults = { weight: "lb", volume: "gal" }
): RecipeData => createInitialRecipeData(genLineId, defaults);

/* ------------------------------ Type guards ------------------------------ */

export const isRecipeData = (x: unknown): x is RecipeData => {
  return isRecipeDataV2(x);
};
export const getRecipeDataValidationIssues = (x: unknown) => {
  return getRecipeDataV2ValidationIssues(x);
};

/**
 * Compatibility guard for persisted V2 recipe snapshots.
 *
 * Older snapshots may predate fields that are now required when accepting new
 * recipe data at an API boundary. Brew history still needs to render those
 * snapshots, so keep this intentionally narrower, tolerant top-level check
 * separate from the strict Zod-backed `isRecipeData` guard.
 */
export { isCompatibleRecipeDataSnapshot } from "@meadtools/brew-domain/recipe-stage";

export type BlendInput = {
  sg: number;
  volumeL: number;
};
