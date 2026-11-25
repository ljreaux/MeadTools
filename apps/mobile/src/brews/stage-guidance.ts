import type { BrewStage } from "@meadtools/brew-domain";
import type { StagePrerequisite, StageWarning } from "@meadtools/brew-domain/stage-flow";

/** The web tracker's strings for each prerequisite, and the label of the Mobile action that meets it. */
export const PREREQUISITE_KEYS: Record<StagePrerequisite, { label: string; hint: string; action?: string }> = {
  linkRecipe: { label: "brews.prereq.linkRecipe", hint: "brews.prereq.linkRecipeHardHint" },
  originalGravity: {
    label: "brews.prereq.originalGravity",
    hint: "brews.prereq.originalGravityHint",
    action: "brews.actions.logOg"
  },
  finalGravity: {
    label: "brews.prereq.finalGravity",
    hint: "brews.prereq.finalGravityHint",
    action: "brews.actions.logFg"
  },
  currentVolume: { label: "brews.prereq.volume", hint: "brews.prereq.volumeHint", action: "brews.actions.logVolume" },
  yeast: { label: "brews.prereq.yeast", hint: "brews.prereq.yeastHint", action: "brews.actions.logYeast" },
  packagingRecorded: {
    label: "brews.prereq.packagingRecorded",
    hint: "brews.prereq.packagingRecordedHint",
    action: "mobileBrews.bottling.action"
  },
  packagedVolume: {
    label: "brews.prereq.packagedVolume",
    hint: "brews.prereq.packagedVolumeHint",
    action: "mobileBrews.bottling.action"
  }
};

/** The web tracker's message for each stage warning. */
export const WARNING_KEYS: Record<StageWarning, string> = {
  missingPrimaryIngredients: "brews.warn.primaryIngredientsMissing",
  missingOriginalGravity: "brews.warn.originalGravityMissing",
  missingFinalGravity: "brews.warn.finalGravityMissing",
  missingYeast: "brews.warn.yeastMissing",
  missingNutrients: "brews.warn.nutrientsMissing",
  finalGravityEstimateMismatch: "brews.warn.finalGravityEstimateMismatch",
  missingSecondaryIngredients: "brews.warn.secondaryIngredientsMissing",
  missingAdditives: "brews.warn.additivesMissing",
  missingCurrentVolume: "brews.warn.currentVolumeMissing",
  secondaryFollowupReadingsMissing: "brews.warn.secondaryFollowupReadingsMissing",
  outstandingRecipeItems: "brews.warn.bulkAgeOutstandingItems",
  missingPackagingEntry: "brews.warn.packagingMissing",
  missingPackagedVolume: "brews.warn.packagedVolumeMissing"
};

export type PrerequisiteRoute =
  | {
      pathname: "/add-entry";
      params: {
        brewId: string;
        name?: string;
        unit?: string;
        stage: string;
        type: string;
        role?: string;
        planned?: string;
        row?: string;
      };
    }
  | { pathname: "/bottling"; params: { brewId: string } };

/**
 * The Mobile screen that meets a prerequisite, or null when Mobile has none
 * (linking a recipe stays on the web). Entries are recorded in the brew's
 * current stage, like the web's stage panels.
 */
export function prerequisiteRoute(
  prerequisite: StagePrerequisite,
  brew: { id: string; name?: string; stage: BrewStage; gravityUnit?: string }
): PrerequisiteRoute | null {
  const entry = { brewId: brew.id, name: brew.name, stage: brew.stage };
  switch (prerequisite) {
    case "originalGravity":
      return { pathname: "/add-entry", params: { ...entry, unit: brew.gravityUnit, type: "GRAVITY", role: "OG" } };
    case "finalGravity":
      return { pathname: "/add-entry", params: { ...entry, unit: brew.gravityUnit, type: "GRAVITY", role: "FG" } };
    case "currentVolume":
      return { pathname: "/add-entry", params: { ...entry, type: "VOLUME" } };
    case "yeast":
      return { pathname: "/add-entry", params: { ...entry, type: "ADDITION", planned: "1", row: "yeast" } };
    case "packagingRecorded":
    case "packagedVolume":
      return { pathname: "/bottling", params: { brewId: brew.id } };
    case "linkRecipe":
      return null;
  }
}
