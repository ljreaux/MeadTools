import type { BrewContainerChange, BrewInventorySelection } from "@meadtools/api-contract/contracts";
// stageConfig.ts
import {
  BREW_ENTRY_TYPE,
  type BrewEntryType,
  type BrewStage,
  type BrewTrackerStage
} from "@/lib/brewEnums";
import type { TFunction } from "i18next";
import type React from "react";

// Panels (create these files/components)
// Example: components/brews/stages/PlannedStagePanel.tsx
import { PlannedStagePanel } from "./stages/PlannedStagePanel";
import { OpenAddEntryArgs } from "./AddBrewEntryDialog";
import { PrimaryStagePanel } from "./stages/PrimaryStagePanel";
import { SecondaryStagePanel } from "./stages/SecondaryStagePanel";
import { BulkAgeStagePanel } from "./stages/BulkAgeStagePanel";
import { PackagedStagePanel } from "./stages/PackagedStagePanel";
import { CompleteStagePanel } from "./stages/CompleteStagePanel";
import {
  CreateBrewEntryInput,
  PatchAccountBrewMetadataInput,
  PatchBrewEntryInput
} from "@/hooks/reactQuery/useAccountBrews";
import type { BrewRecipeStageData } from "@/lib/utils/buildBrewRecipeStageData";
import {
  isPrerequisiteMet,
  isStageWarningActive,
  stageMoveDecision,
  stageWarnings,
  type StageContext as StageFacts,
  type StagePrerequisite,
  type StageWarning as StageWarningId
} from "@meadtools/brew-domain/stage-flow";
import { buildStageContext } from "@meadtools/brew-domain/stage-context";

export type StageStatus = "past" | "current" | "future";
export type BrewEntry = {
  id: string;
  type: BrewEntryType;
  title: string | null;
  note: string | null;
  data: any; // tighten later
  datetime?: string;
  createdAt?: string; // optional
};
export type BrewStageContext = {
  // what stage the brew is currently in (NOT the active tab)
  brewStage: BrewStage;

  // page-level facts the stage panels/prereqs/actions can use
  hasRecipeLinked: boolean;

  // recipe snapshot/provider data that panels can render
  recipe: BrewRecipeStageData["planned"] & {
    derived: BrewRecipeStageData["derived"];
    snapshot: BrewRecipeStageData["snapshot"];
    recipeData: BrewRecipeStageData["recipeData"];
    actual: BrewRecipeStageData["actual"];
    effective: BrewRecipeStageData["effective"];
  };
  brew: {
    id: string;
    entries: BrewEntry[];
    current_volume_liters: number | null;
    effective_current_volume_liters: number | null;
    latest_gravity: number | null;
    effective_latest_gravity: number | null;
  };
};

export type StagePrereq = {
  id: StagePrerequisite;
  label: (t: TFunction) => string;
  isMet: (ctx: BrewStageContext) => boolean;
  hint?: (t: TFunction) => string;
  actionLabel?: (t: TFunction) => string;
  run?: (
    helpers: BrewStageHelpers,
    ctx: BrewStageContext
  ) => Promise<void> | void;
};

export type BrewStageHelpers = {
  moveToStage: (to: BrewStage, datetime?: string, containers?: BrewContainerChange) => Promise<void>;
  openRecordVolume?: () => void;
  acceptRecipeOriginalGravity?: () => Promise<void>;

  addAddition: (input: {
    inventory?: BrewInventorySelection;
    name: string;
    amount?: number;
    unit?: string;
    note?: string;
    recipeIngredientId?: string;
    recipeAdditiveId?: string;
    kind?: "INGREDIENT" | "NUTRIENT" | "YEAST" | "OTHER";
    source?:
      | "recipe_ingredient"
      | "recipe_additive"
      | "recipe_nutrient"
      | "recipe_go_ferm"
      | "recipe_yeast"
      | "manual_yeast"
      | "manual";
    meta?: Record<string, any>;
    datetime?: string;
  }) => Promise<void>;

  addAdditions: (
    inputs: Array<{
      inventory?: BrewInventorySelection;
    name: string;
      amount?: number;
      unit?: string;
      note?: string;
      recipeIngredientId?: string;
      recipeAdditiveId?: string;
      kind?: "INGREDIENT" | "NUTRIENT" | "YEAST" | "OTHER";
      source?:
        | "recipe_ingredient"
        | "recipe_additive"
        | "recipe_nutrient"
        | "recipe_go_ferm"
        | "recipe_yeast"
        | "manual_yeast"
        | "manual";
      meta?: Record<string, any>;
      datetime?: string;
    }>
  ) => Promise<void>;

  openAddEntry?: (args?: OpenAddEntryArgs) => void;
  openStageMoveReview?: (to: BrewStage) => void;
  openOriginalGravityDialog?: () => void;
  openFinalGravityDialog?: () => void;
  addEntry: (input: CreateBrewEntryInput) => Promise<void>;
  patchEntry?: (entryId: string, input: PatchBrewEntryInput) => Promise<void>;
  patchBrewMetadata: (input: PatchAccountBrewMetadataInput) => Promise<void>;
  openLinkRecipePage?: () => void;
};

export type StageAction = {
  id: string;
  label: (t: TFunction) => string;
  when?: (status: StageStatus, ctx: BrewStageContext) => boolean;
  run: (
    helpers: BrewStageHelpers,
    ctx: BrewStageContext
  ) => Promise<void> | void;
  variant?: "default" | "secondary" | "destructive";
};

export type StagePanelProps = {
  t: TFunction;
  status: StageStatus;
  ctx: BrewStageContext;
  helpers: BrewStageHelpers;
  warnings?: StageWarning[];
  readOnly?: boolean;
};

export type StageWarning = {
  id: StageWarningId;
  message: (t: TFunction) => string;
  isActive: (ctx: BrewStageContext) => boolean; // true => show warning
  when: (status: StageStatus, ctx: BrewStageContext) => boolean;
};

export type StageConfig = {
  id: BrewTrackerStage;
  title: (t: TFunction) => string;

  // shown in Future
  prereqs?: StagePrereq[];

  // shown in Current (and optionally Past/Future depending on `when`)
  actions?: StageAction[];

  // small summary blurb for the panel
  description?: (t: TFunction) => string;

  warnings?: StageWarning[];
  Panel?: React.ComponentType<StagePanelProps>;
};

export type StageMoveDecision = {
  allowed: boolean;
  isNoOp: boolean;
  unmet: StagePrereq[];
  direction: "backward" | "forward" | "none";
};

const stageFactsCache = new WeakMap<BrewStageContext, StageFacts>();

/** The shared stage facts (`@meadtools/brew-domain/stage-context`) for a page context. */
export function getStageFacts(ctx: BrewStageContext): StageFacts {
  let facts = stageFactsCache.get(ctx);
  if (!facts) {
    facts = buildStageContext({
      hasRecipeLinked: ctx.hasRecipeLinked,
      recipe: ctx.recipe,
      entries: ctx.brew.entries,
      currentVolumeLiters: ctx.brew.current_volume_liters
    });
    stageFactsCache.set(ctx, facts);
  }
  return facts;
}

const met = (prerequisite: StagePrerequisite) => (ctx: BrewStageContext) =>
  isPrerequisiteMet(prerequisite, getStageFacts(ctx));

const WARNING_MESSAGES: Record<StageWarningId, (t: TFunction) => string> = {
  missingPrimaryIngredients: (t) =>
    t(
      "brews.warn.primaryIngredientsMissing",
      "Not all primary ingredients have been added to this brew yet."
    ),
  missingOriginalGravity: (t) =>
    t(
      "brews.warn.originalGravityMissing",
      "Original gravity has not been logged yet."
    ),
  missingFinalGravity: (t) =>
    t("brews.warn.finalGravityMissing", "Final gravity has not been logged yet."),
  missingYeast: (t) =>
    t("brews.warn.yeastMissing", "Yeast has not been logged yet."),
  missingNutrients: (t) =>
    t(
      "brews.warn.nutrientsMissing",
      "Some planned nutrient additions haven’t been logged yet."
    ),
  finalGravityEstimateMismatch: (t) =>
    t(
      "brews.warn.finalGravityEstimateMismatch",
      "Final gravity is not close to the recipe’s estimated FG."
    ),
  missingSecondaryIngredients: (t) =>
    t(
      "brews.warn.secondaryIngredientsMissing",
      "Some planned secondary additions haven’t been logged yet."
    ),
  missingAdditives: (t) =>
    t(
      "brews.warn.additivesMissing",
      "Some linked recipe additives haven’t been logged yet."
    ),
  missingCurrentVolume: (t) =>
    t(
      "brews.warn.currentVolumeMissing",
      "Current volume has not been recorded yet."
    ),
  secondaryFollowupReadingsMissing: (t) =>
    t(
      "brews.warn.secondaryFollowupReadingsMissing",
      "Secondary additions can change gravity and volume. Take a gravity reading and record current volume before moving on."
    ),
  outstandingRecipeItems: (t) =>
    t(
      "brews.warn.bulkAgeOutstandingItems",
      "Some linked recipe ingredients or additives have not been logged yet."
    ),
  missingPackagingEntry: (t) =>
    t(
      "brews.warn.packagingMissing",
      "Packaging details have not been recorded yet."
    ),
  missingPackagedVolume: (t) =>
    t(
      "brews.warn.packagedVolumeMissing",
      "Packaged volume has not been recorded yet."
    )
};

/** A stage's shared warnings, shown while it is the current stage. */
function warningsFor(stage: BrewTrackerStage): StageWarning[] {
  return stageWarnings(stage).map((id) => ({
    id,
    message: WARNING_MESSAGES[id],
    isActive: (ctx) => isStageWarningActive(id, getStageFacts(ctx)),
    when: (status) => status === "current"
  }));
}

export const STAGE_FLOW: BrewTrackerStage[] = [
  "PLANNED",
  "PRIMARY",
  "SECONDARY",
  "BULK_AGE",
  "PACKAGED",
  "COMPLETE"
];

export function getStageMoveDecision(
  toStage: BrewTrackerStage,
  currentStage: BrewStage,
  ctx: BrewStageContext
): StageMoveDecision {
  const decision = stageMoveDecision(toStage, currentStage, getStageFacts(ctx));
  return {
    ...decision,
    unmet: decision.unmet.map((id) => getStagePrereq(id))
  };
}

/** The web label, hint and action for a shared prerequisite. */
export function getStagePrereq(id: StagePrerequisite): StagePrereq {
  for (const config of Object.values(STAGE_CONFIG)) {
    const prereq = config.prereqs?.find((item) => item.id === id);
    if (prereq) return prereq;
  }
  throw new Error(`No stage prerequisite config for ${id}`);
}

export const STAGE_CONFIG: Record<BrewTrackerStage, StageConfig> = {
  PLANNED: {
    id: "PLANNED",
    title: (t) => t("brewStage.PLANNED"),
    description: (t) =>
      t("brews.stageDesc.planned", "Get everything ready before you start."),
    actions: [
      {
        id: "moveToPrimary",
        label: (t) =>
          t("brews.actions.startPrimary", "Start primary fermentation"),
        when: (status, ctx) => status === "current" && ctx.hasRecipeLinked,
        run: async ({ moveToStage }) => moveToStage("PRIMARY")
      }
    ],
    Panel: PlannedStagePanel
  },

  PRIMARY: {
    id: "PRIMARY",
    title: (t) => t("brewStage.PRIMARY"),
    prereqs: [
      {
        id: "linkRecipe",
        label: (t) => t("brews.prereq.linkRecipe", "Link a recipe"),
        isMet: met("linkRecipe"),
        hint: (t) =>
          t(
            "brews.prereq.linkRecipeHardHint",
            "Brew tracking needs a linked recipe before primary can start."
          ),
        actionLabel: (t) => t("brews.planned.linkRecipeAction", "Link recipe"),
        run: ({ openLinkRecipePage }) => {
          openLinkRecipePage?.();
        }
      }
    ],
    actions: [
      // “Add entry” for primary (multi-type)
      {
        id: "addEntryPrimary",
        label: (t) => t("brews.actions.addEntry", "Add entry"),
        when: (status) => status === "current",
        run: async ({ openAddEntry }) => {
          openAddEntry?.({
            allowedTypes: [
              BREW_ENTRY_TYPE.GRAVITY,
              BREW_ENTRY_TYPE.TEMPERATURE,
              BREW_ENTRY_TYPE.PH,
              BREW_ENTRY_TYPE.NOTE,
              BREW_ENTRY_TYPE.TASTING,
              BREW_ENTRY_TYPE.ISSUE
            ]
          });
        }
      }
    ],
    warnings: warningsFor("PRIMARY"),
    Panel: PrimaryStagePanel
  },

  SECONDARY: {
    id: "SECONDARY",
    title: (t) => t("brewStage.SECONDARY"),
    actions: [
      {
        id: "addEntrySecondary",
        label: (t) => t("brews.actions.addEntry", "Add entry"),
        when: (status) => status === "current",
        run: async ({ openAddEntry }) => {
          openAddEntry?.({
            allowedTypes: [
              BREW_ENTRY_TYPE.GRAVITY,
              BREW_ENTRY_TYPE.TEMPERATURE,
              BREW_ENTRY_TYPE.PH,
              BREW_ENTRY_TYPE.NOTE,
              BREW_ENTRY_TYPE.TASTING,
              BREW_ENTRY_TYPE.ISSUE
            ]
          });
        }
      }
    ],
    warnings: warningsFor("SECONDARY"),
    prereqs: [
      {
        id: "originalGravity",
        label: (t) => t("brews.prereq.originalGravity", "Log original gravity"),
        isMet: met("originalGravity"),
        hint: (t) =>
          t(
            "brews.prereq.originalGravityHint",
            "Log a measured OG or accept the recipe OG before moving out of primary."
          ),
        actionLabel: (t) => t("brews.actions.logOg", "Log OG"),
        run: ({ openOriginalGravityDialog, openAddEntry }) => {
          if (openOriginalGravityDialog) {
            openOriginalGravityDialog();
            return;
          }
          openAddEntry?.({
            presetType: BREW_ENTRY_TYPE.GRAVITY,
            gravityRole: "OG"
          });
        }
      },
      {
        id: "finalGravity",
        label: (t) => t("brews.prereq.finalGravity", "Log final gravity"),
        isMet: met("finalGravity"),
        hint: (t) =>
          t(
            "brews.prereq.finalGravityHint",
            "Log a measured FG before moving out of primary."
          ),
        actionLabel: (t) => t("brews.actions.logFg", "Log FG"),
        run: ({ openFinalGravityDialog, openAddEntry }) => {
          if (openFinalGravityDialog) {
            openFinalGravityDialog();
            return;
          }
          openAddEntry?.({
            presetType: BREW_ENTRY_TYPE.GRAVITY,
            gravityRole: "FG"
          });
        }
      },
      {
        id: "currentVolume",
        label: (t) => t("brews.prereq.volume", "Record secondary volume"),
        isMet: met("currentVolume"),
        hint: (t) =>
          t(
            "brews.prereq.volumeHint",
            "Record the total volume after transferring to secondary so stabilizers and later additions can use the right batch size."
          ),
        actionLabel: (t) => t("brews.actions.logVolume", "Record volume"),
        run: ({ openRecordVolume }) => {
          openRecordVolume?.();
        }
      },
      {
        id: "yeast",
        label: (t) => t("brews.prereq.yeast", "Log yeast"),
        isMet: met("yeast"),
        hint: (t) =>
          t(
            "brews.prereq.yeastHint",
            "Log at least one yeast addition before moving out of primary."
          ),
        actionLabel: (t) => t("brews.actions.logYeast", "Log yeast")
      }
    ],
    Panel: SecondaryStagePanel
  },

  BULK_AGE: {
    id: "BULK_AGE",
    title: (t) => t("brewStage.BULK_AGE"),
    description: (t) =>
      t(
        "brews.stageDesc.bulkAge",
        "Track aging notes, occasional readings, and packaging readiness."
      ),
    warnings: warningsFor("BULK_AGE"),
    Panel: BulkAgeStagePanel
  },

  PACKAGED: {
    id: "PACKAGED",
    title: (t) => t("brewStage.PACKAGED"),
    description: (t) =>
      t(
        "brews.stageDesc.packaged",
        "Record bottle, keg, or package details before completion."
      ),
    warnings: warningsFor("PACKAGED"),
    Panel: PackagedStagePanel
  },

  COMPLETE: {
    id: "COMPLETE",
    title: (t) => t("brewStage.COMPLETE"),
    description: (t) =>
      t(
        "brews.stageDesc.complete",
        "Review final stats, packaging, and tasting notes."
      ),
    prereqs: [
      {
        id: "packagingRecorded",
        label: (t) =>
          t("brews.prereq.packagingRecorded", "Record packaging details"),
        isMet: met("packagingRecorded"),
        hint: (t) =>
          t(
            "brews.prereq.packagingRecordedHint",
            "Save bottle, keg, or mixed packaging details before completing the brew."
          )
      },
      {
        id: "packagedVolume",
        label: (t) =>
          t("brews.prereq.packagedVolume", "Record packaged volume"),
        isMet: met("packagedVolume"),
        hint: (t) =>
          t(
            "brews.prereq.packagedVolumeHint",
            "Record the packaged volume so the final brew summary has a usable yield."
          )
      }
    ],
    Panel: CompleteStagePanel
  }
};
