import type { BrewResponse } from "@meadtools/api-contract";
import {
  checkOriginalGravity,
  originalGravityEntries,
  originalGravitySuggestion,
  type OriginalGravitySource
} from "@meadtools/brew-domain/original-gravity";

import type { BrewEntryOutboxRecord, EnqueueEntryInput } from "@/outbox/entry-outbox-record";
import type { GravityReading } from "@meadtools/brew-domain/gravity-reading";
import { brewStageState } from "@/outbox/stage-change";

export type OriginalGravitySuggestion = {
  suggestedOg: number | null;
  suggestedOgSource: OriginalGravitySource;
  estimatedFg: number | null;
};

const NONE: OriginalGravitySuggestion = { suggestedOg: null, suggestedOgSource: "recipe", estimatedFg: null };

/**
 * The web's Log OG suggestion for a brew: the OG from logged primary
 * ingredients (including ones queued on this device) or the recipe, and the
 * recipe's estimated FG.
 */
export function brewOriginalGravitySuggestion(
  brew: BrewResponse | undefined,
  queued: readonly BrewEntryOutboxRecord[]
): OriginalGravitySuggestion {
  return brew ? originalGravitySuggestion(brewStageState(brew, queued).recipe) : NONE;
}

/**
 * The outbox inputs for an OG: the measured reading and its hidden nutrient
 * basis, the same two entries the web's Log OG dialog saves. Returns the
 * check result instead when the OG and estimated FG do not give a fermentable
 * gravity above 1.
 */
export function buildOriginalGravityEnqueueInputs({
  brewId,
  og,
  estimatedFg,
  suggestion,
  note,
  measuredAt
}: {
  brewId: string;
  og: GravityReading;
  estimatedFg: GravityReading;
  suggestion: OriginalGravitySuggestion;
  note: string;
  measuredAt: Date;
}) {
  const check = checkOriginalGravity({ og: og.sg, fg: estimatedFg.sg, suggestedOg: suggestion.suggestedOg });
  if (!check.valid) return { check, inputs: null };
  const datetime = measuredAt.toISOString();
  const inputs: EnqueueEntryInput[] = originalGravityEntries({
    chosenOg: og.sg,
    suggestedOg: suggestion.suggestedOg ?? og.sg,
    suggestedOgSource: suggestion.suggestedOgSource,
    estimatedFg: estimatedFg.sg,
    display: {
      enteredValue: og.enteredValue,
      enteredUnit: og.unit,
      convertedGravity: og.sg,
      refractometerCorrectionApplied: false
    },
    note: note.trim() || null,
    datetime
  }).map((payload) => ({ brewId, payload: { ...payload, datetime } }));
  return { check, inputs };
}
