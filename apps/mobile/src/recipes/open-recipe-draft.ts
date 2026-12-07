import { MeadToolsApiError } from "@meadtools/api-client";
import { initialNutrientData } from "@meadtools/core/nutrients";
import type { RecipeBuilderData } from "@meadtools/recipe-builder";
import type { DraftHandoff } from "@meadtools/recipe-workflows/draft-handoff";

import { isConnectionError } from "@/api/errors";

import type { OpenedRecipeDraft } from "./recipe-draft-store";

/** Why a draft link did not open. */
export type RecipeDraftFailure = "invalid" | "unavailable" | "offline" | "session" | "failed";

export function recipeDraftFailure(error: unknown): RecipeDraftFailure {
  if (isConnectionError(error)) return "offline";
  if (error instanceof MeadToolsApiError) {
    if (error.status === 401) return "session";
    // Expired, unknown, or made for another account: the server answers alike.
    if (error.status === 404) return "unavailable";
    return "failed";
  }
  // A link that does not decode, or a draft that does not match the format.
  return "invalid";
}

/**
 * The builder data and details for a draft. Missing nutrients start empty,
 * as on the web, so opening a draft never drops its recipe.
 */
export function openedRecipeDraft(handoff: DraftHandoff): OpenedRecipeDraft {
  const { recipeData } = handoff;
  const data: RecipeBuilderData = {
    unitDefaults: recipeData.unitDefaults,
    ingredients: recipeData.ingredients,
    fg: recipeData.fg,
    additives: recipeData.additives,
    notes: recipeData.notes,
    stabilizers: recipeData.stabilizers,
    nutrients: recipeData.nutrients ?? initialNutrientData(),
    ...(recipeData.lossAdjustment ? { lossAdjustment: recipeData.lossAdjustment } : {})
  };
  return {
    data,
    details: {
      name: handoff.name,
      warnings: handoff.warnings,
      assumptions: handoff.assumptions,
      ...(recipeData.flags?.advanced === undefined ? {} : { advanced: recipeData.flags.advanced })
    }
  };
}
