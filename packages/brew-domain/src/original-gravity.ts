import { entryPayload, type BrewNutrientBasisData, type GravityEntryDisplayData } from "./entry-payload";
import type { BrewRecipeStageData } from "./recipe-stage";

/**
 * Logging an original gravity, shared by the web's Log OG dialog and Mobile.
 * An OG is saved as two entries: the measured OG reading, and a hidden
 * `nutrient_basis` reading that records the fermentable gravity nutrients are
 * calculated from.
 */

export type OriginalGravitySource = BrewNutrientBasisData["suggestedOgSource"];

/** An OG further than this from the suggestion asks the brewer to confirm the estimated FG. */
export const SUGGESTED_OG_TOLERANCE = 0.0005;

type SuggestionRecipe = Pick<BrewRecipeStageData, "recipeData" | "derived"> & {
  actual: Pick<BrewRecipeStageData["actual"], "suggestedOriginalGravity" | "suggestedOriginalGravitySource">;
};

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/**
 * The OG to suggest (from logged primary ingredients, else the recipe) and the
 * recipe's estimated FG. Either is null when the brew has no usable value.
 */
export function originalGravitySuggestion(recipe: SuggestionRecipe) {
  const suggested = recipe.actual.suggestedOriginalGravity ?? recipe.derived?.gravity.ogPrimary ?? null;
  const recipeFg = recipe.recipeData?.fg;
  const numericFg = typeof recipeFg === "string" ? Number(recipeFg) : recipeFg;
  return {
    suggestedOg: finite(suggested) && suggested > 1 ? suggested : null,
    suggestedOgSource: (recipe.actual.suggestedOriginalGravitySource ?? "recipe") as OriginalGravitySource,
    estimatedFg: finite(numericFg) && numericFg > 0 ? numericFg : null
  };
}

/**
 * Checks an OG and estimated FG (both SG). The OG must be above 1, the FG
 * positive, and the fermentable gravity (1 + OG − FG) above 1.
 */
export function checkOriginalGravity({
  og,
  fg,
  suggestedOg
}: {
  og: number;
  fg: number;
  suggestedOg: number | null;
}) {
  const fermentableSg = finite(og) && finite(fg) ? 1 + (og - fg) : null;
  return {
    fermentableSg,
    differsFromSuggested: finite(suggestedOg) && suggestedOg > 1 && finite(og) && Math.abs(og - suggestedOg) > SUGGESTED_OG_TOLERANCE,
    valid: finite(og) && og > 1 && finite(fg) && fg > 0 && fermentableSg != null && fermentableSg > 1
  };
}

export type OriginalGravityInput = {
  chosenOg: number;
  /** The suggested OG, or the chosen OG when nothing was suggested. */
  suggestedOg: number;
  suggestedOgSource: OriginalGravitySource;
  estimatedFg: number;
  display?: GravityEntryDisplayData;
  note?: string | null;
  datetime?: string;
};

/** The OG reading and its nutrient basis, as the web saves them, in that order. */
export function originalGravityEntries(input: OriginalGravityInput) {
  const fermentableSg = 1 + (input.chosenOg - input.estimatedFg);
  return [
    entryPayload.gravity(input.chosenOg, input.note ?? null, {
      readingRole: "OG",
      source: "measured",
      datetime: input.datetime,
      display: input.display
    }),
    entryPayload.gravity(fermentableSg, null, {
      readingRole: "GENERAL",
      source: "nutrient_basis",
      hidden: true,
      datetime: input.datetime,
      nutrientBasis: {
        chosenOg: input.chosenOg,
        suggestedOg: input.suggestedOg,
        suggestedOgSource: input.suggestedOgSource,
        estimatedFg: input.estimatedFg,
        fermentableSg,
        warningAcknowledged: Math.abs(input.chosenOg - input.suggestedOg) > SUGGESTED_OG_TOLERANCE
      }
    })
  ] as const;
}
