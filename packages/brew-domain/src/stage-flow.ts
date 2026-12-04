import type { BrewStage } from "./projection";

/**
 * The brew tracker's stage path, move rules and stage warnings, used by the
 * web tracker and Mobile. Stabilized and backsweetened brews are shown as bulk
 * aging, moving backward is always allowed, and moving forward requires the
 * destination's prerequisites. Build the context with `buildStageContext`
 * (`./stage-context`).
 */
export const STAGE_FLOW = [
  "PLANNED",
  "PRIMARY",
  "SECONDARY",
  "BULK_AGE",
  "PACKAGED",
  "COMPLETE"
] as const satisfies readonly BrewStage[];

export type TrackerStage = (typeof STAGE_FLOW)[number];

export function trackerStage(stage: BrewStage): TrackerStage {
  return stage === "STABILIZED" || stage === "BACKSWEETENED" ? "BULK_AGE" : stage;
}

export type StagePrerequisite =
  | "linkRecipe"
  | "originalGravity"
  | "finalGravity"
  | "currentVolume"
  | "yeast"
  | "packagingRecorded"
  | "packagedVolume";

/** Reminders shown on the current stage. They never block a move. */
export type StageWarning =
  | "missingPrimaryIngredients"
  | "missingOriginalGravity"
  | "missingFinalGravity"
  | "missingYeast"
  | "missingNutrients"
  | "finalGravityEstimateMismatch"
  | "missingSecondaryIngredients"
  | "missingAdditives"
  | "missingCurrentVolume"
  | "secondaryFollowupReadingsMissing"
  | "outstandingRecipeItems"
  | "missingPackagingEntry"
  | "missingPackagedVolume";

/** Facts about a brew that stage prerequisites and warnings depend on. */
export type StageContext = {
  hasRecipeLinked: boolean;
  hasOriginalGravity: boolean;
  /** A measured FG reading. */
  hasFinalGravity: boolean;
  hasYeastAddition: boolean;
  hasCurrentVolume: boolean;
  hasPackagingEntry: boolean;
  /** A packaging entry with a packaged volume, or a recorded current volume. */
  hasPackagedVolume: boolean;
  missingPrimaryIngredients: boolean;
  missingSecondaryIngredients: boolean;
  missingAdditives: boolean;
  missingPlannedNutrients: boolean;
  finalGravityOutsideEstimate: boolean;
  needsSecondaryFollowupReadings: boolean;
};

const PREREQUISITES: Partial<Record<TrackerStage, readonly StagePrerequisite[]>> = {
  PRIMARY: ["linkRecipe"],
  SECONDARY: ["originalGravity", "finalGravity", "currentVolume", "yeast"],
  COMPLETE: ["packagingRecorded", "packagedVolume"]
};

export function isPrerequisiteMet(prerequisite: StagePrerequisite, context: StageContext) {
  switch (prerequisite) {
    case "linkRecipe":
      return context.hasRecipeLinked;
    case "originalGravity":
      return context.hasOriginalGravity;
    case "finalGravity":
      return context.hasFinalGravity;
    case "currentVolume":
      return context.hasCurrentVolume;
    case "yeast":
      return context.hasYeastAddition;
    case "packagingRecorded":
      return context.hasPackagingEntry;
    case "packagedVolume":
      return context.hasPackagedVolume;
  }
}

/**
 * The prerequisites a forward move from `current` to `to` must meet, met or
 * not. A move that crosses into secondary or later from before secondary uses
 * secondary's prerequisites, exactly like the web tracker.
 */
export function stagePrerequisites(to: TrackerStage, current: BrewStage): readonly StagePrerequisite[] {
  const toIndex = STAGE_FLOW.indexOf(to);
  const fromIndex = STAGE_FLOW.indexOf(trackerStage(current));
  if (toIndex <= fromIndex) return [];
  const secondaryIndex = STAGE_FLOW.indexOf("SECONDARY");
  return fromIndex < secondaryIndex && toIndex >= secondaryIndex
    ? PREREQUISITES.SECONDARY ?? []
    : PREREQUISITES[to] ?? [];
}

/**
 * The checklist shown before a forward move: each prerequisite with whether
 * it is met. Final gravity stays hidden until an OG is logged, as on the web,
 * so the list asks for one reading at a time.
 */
export function stageChecklist(to: TrackerStage, current: BrewStage, context: StageContext) {
  return stagePrerequisites(to, current)
    .filter((prerequisite) => prerequisite !== "finalGravity" || context.hasOriginalGravity)
    .map((prerequisite) => ({ prerequisite, met: isPrerequisiteMet(prerequisite, context) }));
}

const WARNINGS: Partial<Record<TrackerStage, readonly StageWarning[]>> = {
  PRIMARY: [
    "missingPrimaryIngredients",
    "missingOriginalGravity",
    "missingFinalGravity",
    "missingYeast",
    "missingNutrients",
    "finalGravityEstimateMismatch"
  ],
  SECONDARY: [
    "missingPrimaryIngredients",
    "missingSecondaryIngredients",
    "missingAdditives",
    "missingCurrentVolume",
    "secondaryFollowupReadingsMissing"
  ],
  BULK_AGE: ["missingFinalGravity", "missingCurrentVolume", "outstandingRecipeItems"],
  PACKAGED: ["missingPackagingEntry", "missingPackagedVolume"]
};

export function isStageWarningActive(warning: StageWarning, context: StageContext) {
  switch (warning) {
    case "missingPrimaryIngredients":
      return context.missingPrimaryIngredients;
    case "missingOriginalGravity":
      return !context.hasOriginalGravity;
    case "missingFinalGravity":
      return !context.hasFinalGravity;
    case "missingYeast":
      return !context.hasYeastAddition;
    case "missingNutrients":
      return context.missingPlannedNutrients;
    case "finalGravityEstimateMismatch":
      return context.finalGravityOutsideEstimate;
    case "missingSecondaryIngredients":
      return context.missingSecondaryIngredients;
    case "missingAdditives":
      return context.missingAdditives;
    case "missingCurrentVolume":
      return !context.hasCurrentVolume;
    case "secondaryFollowupReadingsMissing":
      return context.needsSecondaryFollowupReadings;
    case "outstandingRecipeItems":
      return context.missingSecondaryIngredients || context.missingAdditives;
    case "missingPackagingEntry":
      return !context.hasPackagingEntry;
    case "missingPackagedVolume":
      return !context.hasPackagedVolume;
  }
}

/** Every warning a stage can show, in display order. */
export function stageWarnings(stage: TrackerStage): readonly StageWarning[] {
  return WARNINGS[stage] ?? [];
}

/** The warnings to show while the brew is in `stage`. */
export function activeStageWarnings(stage: BrewStage, context: StageContext): StageWarning[] {
  return stageWarnings(trackerStage(stage)).filter((warning) => isStageWarningActive(warning, context));
}

export type StageMoveDecision = {
  allowed: boolean;
  isNoOp: boolean;
  direction: "forward" | "backward" | "none";
  unmet: StagePrerequisite[];
};

/**
 * Whether the brew can move from `current` to `to`. Moving backward is always
 * allowed; moving forward needs every prerequisite in `stagePrerequisites`.
 */
export function stageMoveDecision(
  to: TrackerStage,
  current: BrewStage,
  context: StageContext
): StageMoveDecision {
  const from = trackerStage(current);
  const toIndex = STAGE_FLOW.indexOf(to);
  const fromIndex = STAGE_FLOW.indexOf(from);

  if (to === from) return { allowed: false, isNoOp: true, direction: "none", unmet: [] };
  if (toIndex < fromIndex) return { allowed: true, isNoOp: false, direction: "backward", unmet: [] };

  const unmet = stagePrerequisites(to, current).filter(
    (prerequisite) => !isPrerequisiteMet(prerequisite, context)
  );
  return { allowed: unmet.length === 0, isNoOp: false, direction: "forward", unmet };
}
