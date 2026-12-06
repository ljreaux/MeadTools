import { initialNutrientData } from "@meadtools/core/nutrients";
import type { RecipeBuilderData } from "@meadtools/recipe-builder";
import type { RecipeDataV2 } from "@meadtools/schemas";

import type { OpenedRecipeDraft } from "./recipe-draft-store";

/**
 * Where an unsaved copy of a public recipe keeps its edits on the device.
 * One per recipe, so tapping Save a copy again picks up where the brewer
 * left off, like opening a draft link again.
 */
export function recipeCopyKey(recipeId: number) {
  return `copy-${recipeId}`;
}

/**
 * Another brewer's public recipe as an unsaved draft for the builder. Like
 * the web's Save a copy, it keeps the recipe's data but not its privacy,
 * activity emails or advanced flag; the name starts as the original's.
 */
export function copiedRecipeDraft(recipe: {
  id: number;
  name: string;
  data: RecipeDataV2;
  author: string | null;
}): OpenedRecipeDraft {
  const { data } = recipe;
  const builderData: RecipeBuilderData = {
    unitDefaults: data.unitDefaults,
    ingredients: data.ingredients,
    fg: data.fg,
    additives: data.additives,
    notes: data.notes,
    stabilizers: data.stabilizers,
    nutrients: data.nutrients ?? initialNutrientData(),
    ...(data.lossAdjustment ? { lossAdjustment: data.lossAdjustment } : {})
  };
  return {
    data: builderData,
    details: {
      name: recipe.name.trim(),
      warnings: [],
      assumptions: [],
      copyOf: { recipeId: recipe.id, author: recipe.author }
    }
  };
}
