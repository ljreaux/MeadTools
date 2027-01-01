import { BREW_ENTRY_TYPE } from "@/lib/brewEnums";

/** The entry types each history filter shows, in the editor and the public viewer. */
export const HISTORY_FILTER_TYPES = {
  readings: [
    BREW_ENTRY_TYPE.GRAVITY,
    BREW_ENTRY_TYPE.TEMPERATURE,
    BREW_ENTRY_TYPE.PH
  ],
  additions: [BREW_ENTRY_TYPE.ADDITION],
  volume: [BREW_ENTRY_TYPE.VOLUME],
  notes: [BREW_ENTRY_TYPE.NOTE, BREW_ENTRY_TYPE.TASTING, BREW_ENTRY_TYPE.ISSUE],
  stageChanges: [BREW_ENTRY_TYPE.STAGE_CHANGE],
  packaging: [BREW_ENTRY_TYPE.PACKAGING]
} satisfies Record<string, string[]> as Record<
  "readings" | "additions" | "volume" | "notes" | "stageChanges" | "packaging",
  string[]
>;

export type HistoryFilter = keyof typeof HISTORY_FILTER_TYPES;

export function isHistoryFilter(value: string): value is HistoryFilter {
  return Object.prototype.hasOwnProperty.call(HISTORY_FILTER_TYPES, value);
}
