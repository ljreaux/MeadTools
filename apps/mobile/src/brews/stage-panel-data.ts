import type { BrewResponse } from "@meadtools/api-contract";
import { entryPayload } from "@meadtools/brew-domain/entry-payload";
import { buildBrewAddition, getPlannedIngredientAmounts } from "@meadtools/brew-domain/planned-additions";
import {
  scaleAdditiveSuggestions,
  scaleSecondaryIngredientSuggestions,
  type ScaledAdditiveSuggestion,
  type ScaledIngredientSuggestion
} from "@meadtools/brew-domain/scaling";
import {
  bulkAgeStageState,
  completeStageState,
  getAdditiveAmount,
  getIngredientAmount,
  packagedStageState,
  plannedStageSummary,
  primaryStageState,
  secondaryStageState,
  supplementalStabilizerAdditions,
  type StageBrew
} from "@meadtools/brew-domain/stage-panels";

import { buildPlannedAddition, plannedAdditionRows, type PlannedRow } from "@/entries/planned-additions";
import type { BrewEntryOutboxRecord, EnqueueEntryInput } from "@/outbox/entry-outbox-record";
import { brewStageState } from "@/outbox/stage-change";

type Translate = (key: string, fallback: string) => string;

/** Whether a logged item's entry is on the server, or only queued on this device. */
export type LoggedStatus = "logged" | "queued" | null;

/**
 * The Planned and Primary panels' data for a brew, counting entries queued on
 * this device, from the same shared helpers as the web panels.
 */
function recipeVolumeUnit(recipe: ReturnType<typeof brewStageState>["recipe"]) {
  return recipe.recipeData?.unitDefaults.volume ?? recipe.derived?.volume.unit ?? "gal";
}

/** The unit the web shows a brew's volumes in: its recipe's, or US gallons without one. */
export function brewVolumeUnit(brew: BrewResponse, records: readonly BrewEntryOutboxRecord[]) {
  return recipeVolumeUnit(brewStageState(brew, records).recipe);
}

export function stagePanelData(
  brew: BrewResponse,
  records: readonly BrewEntryOutboxRecord[],
  formatPh: (ph: number) => string = String
) {
  const { recipe, entries } = brewStageState(brew, records);
  const flat = { ...recipe.planned, actual: recipe.actual, derived: recipe.derived, recipeData: recipe.recipeData, snapshot: recipe.snapshot };
  const serverIds = new Set(brew.entries.map((entry) => entry.id));
  const stageBrew: StageBrew = {
    current_volume_liters: brew.current_volume_liters,
    latest_gravity: brew.latest_gravity ?? null,
    effective_latest_gravity: recipe.effective.latestGravity,
    entries
  };
  return {
    planned: plannedStageSummary(flat, brew.recipe_id !== null),
    primary: primaryStageState(flat, brew.current_volume_liters),
    secondary: secondaryStageState(flat, stageBrew, formatPh),
    bulkAge: bulkAgeStageState(flat, stageBrew),
    packaged: packagedStageState(stageBrew),
    complete: completeStageState(flat, stageBrew),
    /** The recipe's volume unit, which the web panels show volumes in. */
    volumeUnit: recipeVolumeUnit(recipe),
    status(entryId: string | null | undefined): LoggedStatus {
      if (!entryId) return null;
      return serverIds.has(entryId) ? "logged" : "queued";
    },
    /** A logged recipe note is queued while only an outbox record carries it. */
    noteStatus(noteId: string): LoggedStatus {
      const queued = records.some((record) =>
        !serverIds.has(record.clientEntryId) &&
        record.delivery.status !== "terminal_failure" &&
        record.request.type === "NOTE" &&
        (record.request.data as { recipeNoteId?: unknown } | null | undefined)?.recipeNoteId === noteId
      );
      return queued ? "queued" : "logged";
    }
  };
}

const nutrientLabel = (translate: Translate) => (index: number) =>
  translate("brews.primary.nutrientAddition", `Nutrient addition ${index}`).replace("{{index}}", String(index));

/**
 * Every unlogged primary ingredient at its planned amount, exactly as the
 * web's Log missing ingredients saves them.
 */
export function missingIngredientInputs(
  brew: BrewResponse,
  records: readonly BrewEntryOutboxRecord[],
  translate: Translate,
  measuredAt: Date
): EnqueueEntryInput[] {
  const datetime = measuredAt.toISOString();
  return stagePanelData(brew, records).primary.missingIngredients.map((item) => {
    const { amount, unit } = getIngredientAmount(item.line);
    const payload = buildBrewAddition(
      {
        name: item.name,
        amount,
        unit,
        recipeIngredientId: String(item.line.lineId),
        source: "recipe_ingredient",
        meta: {
          plannedAmount: amount,
          plannedUnit: unit,
          catalogReference:
            item.line.ref.kind === "catalog" ? { catalog: "ingredient", id: String(item.line.ref.ingredientId) } : undefined
        },
        datetime
      },
      translate
    );
    return { brewId: brew.id, payload: { ...payload, datetime } };
  });
}

/** Marks the recipe's Go-Ferm as not used, like the web's Mark not used. Null when there is none to mark. */
export function goFermNotUsedInput(
  brew: BrewResponse,
  records: readonly BrewEntryOutboxRecord[],
  translate: Translate,
  measuredAt: Date
): EnqueueEntryInput | null {
  const row = plannedAdditionRows(brew, records, nutrientLabel(translate)).rows.find(
    (item) => item.id === "go-ferm" && item.status === "available"
  );
  if (!row) return null;
  const datetime = measuredAt.toISOString();
  return { brewId: brew.id, payload: buildPlannedAddition(row, { name: row.name, note: "", datetime, skipGoFerm: true }, translate) };
}

/** Logs a recipe primary note, as the web's Add note does. */
export function recipeNoteInput(brewId: string, note: { id: string; text: string }, measuredAt: Date): EnqueueEntryInput {
  const datetime = measuredAt.toISOString();
  return {
    brewId,
    payload: {
      ...entryPayload.note(note.text, "Recipe primary note", { source: "recipe_primary_note", recipeNoteId: note.id }, datetime),
      datetime
    }
  };
}

/** Secondary ingredient and additive amounts scaled to the brew's current volume, as the web's Scale buttons do. */
export function scaledSuggestions(brew: BrewResponse, records: readonly BrewEntryOutboxRecord[]) {
  const { recipe } = brewStageState(brew, records);
  const recipeBaseVolumeL = recipe.derived?.volume.totalL ?? null;
  return {
    ingredients: scaleSecondaryIngredientSuggestions({
      lines: recipe.planned.secondaryIngredients,
      loggedIds: new Set(recipe.actual.loggedRecipeIngredientIds),
      currentVolumeL: brew.current_volume_liters,
      recipeBaseVolumeL
    }),
    additives: scaleAdditiveSuggestions({
      lines: recipe.planned.additives,
      loggedIds: new Set(recipe.actual.loggedRecipeAdditiveIds),
      currentVolumeL: brew.current_volume_liters,
      recipeBaseVolumeL
    })
  };
}

type Scaled = {
  ingredients: Map<string, ScaledIngredientSuggestion>;
  additives: Map<string, ScaledAdditiveSuggestion>;
};

/** A planned row with its amounts replaced by the scaled suggestion, as the web's dialog receives it. */
export function applyScaledSuggestion(row: PlannedRow, scaled: Scaled): PlannedRow {
  if (row.recipeIngredientId) {
    const suggestion = scaled.ingredients.get(row.recipeIngredientId);
    if (!suggestion) return row;
    return {
      ...row,
      amount: suggestion.basisAmount,
      unit: suggestion.basisUnit,
      weightAmount: suggestion.weightAmount,
      weightUnit: suggestion.weightUnit,
      volumeAmount: suggestion.volumeAmount,
      volumeUnit: suggestion.volumeUnit
    };
  }
  if (row.recipeAdditiveId) {
    const suggestion = scaled.additives.get(row.recipeAdditiveId);
    return suggestion ? { ...row, amount: suggestion.amount, unit: suggestion.unit } : row;
  }
  return row;
}

/**
 * Every unlogged secondary ingredient, exactly as the web's Log missing
 * additions saves them (scaled when `scaled` is given).
 */
export function missingSecondaryInputs(
  brew: BrewResponse,
  records: readonly BrewEntryOutboxRecord[],
  translate: Translate,
  measuredAt: Date,
  scaled?: Scaled
): EnqueueEntryInput[] {
  const datetime = measuredAt.toISOString();
  return stagePanelData(brew, records).secondary.missingIngredients.map((item) => {
    const suggestion = scaled?.ingredients.get(String(item.line.lineId));
    const { amount, unit } = suggestion ? { amount: suggestion.basisAmount, unit: suggestion.basisUnit } : getIngredientAmount(item.line);
    const planned = getPlannedIngredientAmounts(item.line);
    const plannedAmounts = suggestion
      ? {
          basis: planned.basis,
          weightAmount: suggestion.weightAmount,
          weightUnit: suggestion.weightUnit,
          volumeAmount: suggestion.volumeAmount,
          volumeUnit: suggestion.volumeUnit
        }
      : planned;
    const payload = buildBrewAddition(
      {
        name: item.name,
        amount,
        unit,
        recipeIngredientId: String(item.line.lineId),
        kind: "INGREDIENT",
        source: "recipe_ingredient",
        meta: { plannedAmount: amount, plannedUnit: unit, ...plannedAmounts, stage: "SECONDARY" },
        datetime
      },
      translate
    );
    return { brewId: brew.id, payload: { ...payload, datetime } };
  });
}

/** Every unlogged recipe additive, exactly as the web's Log missing additives saves them. */
export function missingAdditiveInputs(
  brew: BrewResponse,
  records: readonly BrewEntryOutboxRecord[],
  translate: Translate,
  measuredAt: Date,
  scaled?: Scaled
): EnqueueEntryInput[] {
  const datetime = measuredAt.toISOString();
  return stagePanelData(brew, records).secondary.missingAdditives.map((item) => {
    const suggestion = scaled?.additives.get(String(item.line.lineId));
    const { amount, unit } = suggestion ? { amount: suggestion.amount, unit: suggestion.unit } : getAdditiveAmount(item.line);
    const payload = buildBrewAddition(
      {
        name: item.name,
        amount,
        unit,
        recipeAdditiveId: String(item.line.lineId),
        kind: "OTHER",
        source: "recipe_additive",
        meta: { plannedAmount: amount, plannedUnit: unit, stage: "SECONDARY" },
        datetime
      },
      translate
    );
    return { brewId: brew.id, payload: { ...payload, datetime } };
  });
}

/** The supplemental stabilizers the web's Log supplemental stabilizers saves, or none. */
export function supplementalStabilizerInputs(
  brew: BrewResponse,
  records: readonly BrewEntryOutboxRecord[],
  translate: Translate,
  measuredAt: Date
): EnqueueEntryInput[] {
  const { secondary } = stagePanelData(brew, records);
  if (!secondary.supplemental || !secondary.stabilizerPlan) return [];
  const datetime = measuredAt.toISOString();
  const note = translate(
    "brews.secondary.supplementalStabilizerNote",
    "Supplemental stabilizer addition after secondary dilution changed."
  );
  return supplementalStabilizerAdditions(secondary.supplemental, secondary.stabilizerPlan, note).map((input) => {
    const payload = buildBrewAddition({ ...input, datetime }, translate);
    return { brewId: brew.id, payload: { ...payload, datetime } };
  });
}

/** Logs a recipe secondary note, as the web's Add note does. */
export function secondaryNoteInput(brewId: string, note: { id: string; text: string }, measuredAt: Date): EnqueueEntryInput {
  const datetime = measuredAt.toISOString();
  return {
    brewId,
    payload: {
      ...entryPayload.note(note.text, "Recipe secondary note", { source: "recipe_secondary_note", recipeNoteId: note.id }, datetime),
      datetime
    }
  };
}
