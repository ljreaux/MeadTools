import type { BrewResponse } from "@meadtools/api-contract";
import { entryPayload } from "@meadtools/brew-domain/entry-payload";
import { buildBrewAddition } from "@meadtools/brew-domain/planned-additions";
import { getIngredientAmount, plannedStageSummary, primaryStageState } from "@meadtools/brew-domain/stage-panels";

import { buildPlannedAddition, plannedAdditionRows } from "@/entries/planned-additions";
import type { BrewEntryOutboxRecord, EnqueueEntryInput } from "@/outbox/entry-outbox-record";
import { brewStageState } from "@/outbox/stage-change";

type Translate = (key: string, fallback: string) => string;

/** Whether a logged item's entry is on the server, or only queued on this device. */
export type LoggedStatus = "logged" | "queued" | null;

/**
 * The Planned and Primary panels' data for a brew, counting entries queued on
 * this device, from the same shared helpers as the web panels.
 */
export function stagePanelData(brew: BrewResponse, records: readonly BrewEntryOutboxRecord[]) {
  const { recipe } = brewStageState(brew, records);
  const flat = { ...recipe.planned, actual: recipe.actual, derived: recipe.derived, recipeData: recipe.recipeData, snapshot: recipe.snapshot };
  const serverIds = new Set(brew.entries.map((entry) => entry.id));
  return {
    planned: plannedStageSummary(flat, brew.recipe_id !== null),
    primary: primaryStageState(flat, brew.current_volume_liters),
    /** The recipe's volume unit, which the web panels show volumes in. */
    volumeUnit: recipe.recipeData?.unitDefaults.volume ?? recipe.derived?.volume.unit ?? "gal",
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
