import type {
  BrewEntryTypeResponse,
  BrewStageResponse
} from "@meadtools/api-contract";

export const BREW_STAGE = {
  PLANNED: "PLANNED",
  PRIMARY: "PRIMARY",
  SECONDARY: "SECONDARY",
  BULK_AGE: "BULK_AGE",
  STABILIZED: "STABILIZED",
  BACKSWEETENED: "BACKSWEETENED",
  PACKAGED: "PACKAGED",
  COMPLETE: "COMPLETE"
} as const satisfies Record<BrewStageResponse, BrewStageResponse>;

export type BrewStage = (typeof BREW_STAGE)[keyof typeof BREW_STAGE];

// The web tracker uses six panels, shared with Mobile.
export { trackerStage as getBrewTrackerStage } from "@meadtools/brew-domain/stage-flow";
export type { TrackerStage as BrewTrackerStage } from "@meadtools/brew-domain/stage-flow";

export const BREW_ENTRY_TYPE = {
  NOTE: "NOTE",
  TASTING: "TASTING",
  ISSUE: "ISSUE",
  GRAVITY: "GRAVITY",
  VOLUME: "VOLUME",
  TEMPERATURE: "TEMPERATURE",
  PH: "PH",
  STAGE_CHANGE: "STAGE_CHANGE",
  PACKAGING: "PACKAGING",
  ADDITION: "ADDITION",
  NUTRIENT: "NUTRIENT",
  RACKING: "RACKING",
  STABILIZATION: "STABILIZATION",
  BACKSWEETENING: "BACKSWEETENING"
} as const satisfies Record<BrewEntryTypeResponse, BrewEntryTypeResponse>;

export type BrewEntryType =
  (typeof BREW_ENTRY_TYPE)[keyof typeof BREW_ENTRY_TYPE];

export const TEMP_UNITS = {
  F: "F",
  C: "C"
} as const;

export type TempUnits = (typeof TEMP_UNITS)[keyof typeof TEMP_UNITS];

export const GRAVITY_UNITS = {
  SG: "SG",
  BRIX: "BRIX"
} as const;

export type GravityUnit = (typeof GRAVITY_UNITS)[keyof typeof GRAVITY_UNITS];
