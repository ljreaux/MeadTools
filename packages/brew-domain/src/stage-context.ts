import { parseNumber } from "@meadtools/core/numeric";

import type { BrewRecipeStageData } from "./recipe-stage";
import type { StageContext } from "./stage-flow";

/** The parts of `buildBrewRecipeStageData` output the stage rules read. */
export type StageRecipe = Pick<
  BrewRecipeStageData["planned"],
  "primaryIngredients" | "secondaryIngredients" | "additives" | "nutrientPlan"
> &
  Pick<BrewRecipeStageData, "actual" | "recipeData">;

export type StageEntry = {
  type: string;
  datetime?: string | null;
  createdAt?: string | null;
  data?: unknown;
};

export type StageContextInput = {
  hasRecipeLinked: boolean;
  recipe: StageRecipe;
  /** The brew's entries, plus any a client has queued but not sent. */
  entries: readonly StageEntry[];
  /** The recorded current volume, or one a client has queued. */
  currentVolumeLiters: number | null | undefined;
};

/** FG further than this from the recipe's estimate gets a warning. */
export const FINAL_GRAVITY_ESTIMATE_TOLERANCE = 0.005;

function positive(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function namedLineIds(lines: readonly { name?: string | null; lineId: string | number }[] | null | undefined) {
  return new Set((lines ?? []).filter((line) => (line.name ?? "").trim().length > 0).map((line) => String(line.lineId)));
}

function hasUnlogged(planned: Set<string>, logged: readonly string[]) {
  const loggedIds = new Set(logged);
  for (const id of planned) if (!loggedIds.has(id)) return true;
  return false;
}

/**
 * Rows the server adds for its own calculations (the ABV estimate, the
 * nutrient basis gravity) and hidden rows such as image attachments. They are
 * not readings the brewer took, so they never satisfy a follow-up reading.
 */
function isSystemEntry(entry: StageEntry) {
  const data = entry.data as { hidden?: unknown; source?: unknown } | null | undefined;
  return data?.hidden === true || data?.source === "abv_estimate" || data?.source === "nutrient_basis";
}

function time(value?: string | null) {
  if (!value) return 0;
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Builds the facts stage prerequisites and warnings read, from a brew's
 * recipe stage data and entries. Recipe items only count as missing when the
 * brew has a linked recipe.
 */
export function buildStageContext({
  hasRecipeLinked,
  recipe,
  entries,
  currentVolumeLiters
}: StageContextInput): StageContext {
  const { actual } = recipe;
  const plannedSecondary = namedLineIds(recipe.secondaryIngredients);
  const missingPrimaryIngredients =
    hasRecipeLinked && hasUnlogged(namedLineIds(recipe.primaryIngredients), actual.loggedRecipeIngredientIds);
  const missingSecondaryIngredients =
    hasRecipeLinked && hasUnlogged(plannedSecondary, actual.loggedRecipeIngredientIds);
  const missingAdditives =
    hasRecipeLinked && hasUnlogged(namedLineIds(recipe.additives), actual.loggedRecipeAdditiveIds);

  const plannedNutrientAdditions = positive(recipe.nutrientPlan?.derived.numberOfAdditions)
    ? Math.floor(recipe.nutrientPlan.derived.numberOfAdditions)
    : 0;
  const missingPlannedNutrients =
    plannedNutrientAdditions > 0 &&
    Object.values(actual.remainingNutrientGrams ?? {}).some(
      (grams) => typeof grams === "number" && Number.isFinite(grams) && grams > 0.01
    );

  const finalGravity = actual.finalGravity?.gravity;
  const estimatedFinalGravity = parseNumber(recipe.recipeData?.fg ?? "");
  const finalGravityOutsideEstimate =
    typeof finalGravity === "number" &&
    Number.isFinite(finalGravity) &&
    positive(estimatedFinalGravity) &&
    Math.abs(finalGravity - estimatedFinalGravity) > FINAL_GRAVITY_ESTIMATE_TOLERANCE;

  // Secondary additions change gravity and volume, so both need a reading
  // the brewer took at or after the latest one.
  let latestSecondaryAddition = 0;
  for (const id of plannedSecondary) {
    for (const addition of actual.additionsByRecipeIngredientId[id] ?? []) {
      latestSecondaryAddition = Math.max(latestSecondaryAddition, time(addition.datetime));
    }
  }
  const readingAfter = (type: string) =>
    entries.some(
      (entry) =>
        entry.type === type &&
        !isSystemEntry(entry) &&
        time(entry.datetime ?? entry.createdAt) >= latestSecondaryAddition
    );
  const needsSecondaryFollowupReadings =
    latestSecondaryAddition > 0 && (!readingAfter("GRAVITY") || !readingAfter("VOLUME"));

  const hasCurrentVolume = positive(currentVolumeLiters);
  const packaging = entries.find((entry) => entry.type === "PACKAGING");
  const packagedLiters = (packaging?.data as { packagedVolumeLiters?: unknown } | null | undefined)
    ?.packagedVolumeLiters;

  return {
    hasRecipeLinked,
    hasOriginalGravity: Boolean(actual.originalGravity),
    hasFinalGravity: Boolean(actual.finalGravity),
    hasYeastAddition: Boolean(actual.yeastAddition),
    hasCurrentVolume,
    hasPackagingEntry: packaging !== undefined,
    hasPackagedVolume: positive(packagedLiters) || hasCurrentVolume,
    missingPrimaryIngredients,
    missingSecondaryIngredients,
    missingAdditives,
    missingPlannedNutrients,
    finalGravityOutsideEstimate,
    needsSecondaryFollowupReadings
  };
}
