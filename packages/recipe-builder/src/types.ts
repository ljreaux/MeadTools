import { initialNutrientData, type NutrientData } from "@meadtools/core/nutrients";

/** Creates a stable, client-side id for an ingredient, additive or note line. */
export type CreateLineId = () => string;

/* ----------------------------- Units ----------------------------- */

export type WeightUnit = "kg" | "g" | "lb" | "oz";
export type VolumeUnit =
  | "L"
  | "mL"
  | "gal" // US gallon
  | "qt" // US quart
  | "pt" // US pint
  | "fl_oz" // US fluid ounce
  | "imp_gal" // Imperial gallon
  | "imp_qt"
  | "imp_pt"
  | "imp_fl_oz";

/** Numeric input kept as a string so an input can be "". Example: "79.6" */
export type NumericInputString = string;

/* -------------------------- Catalog items -------------------------- */

/** An ingredient catalog item, kept separate from the recipe's stored line state. */
export type IngredientCatalogItem = {
  id: number | string;
  name: string;
  sugar_content: string;
  water_content: string;
  category: string;
  translationKey?: string;
};

export type AdditiveCatalogItem = {
  id: string;
  name: string;
  dosage: string;
  unit: string;
};

/**
 * What a recipe line uses to identify the ingredient the user picked.
 * - "catalog": picked from the ingredient catalog (stores the id)
 * - "custom": typed by the user (stores only the name)
 *
 * The name is always stored on the line so there is something to display.
 */
export type IngredientRef =
  | { kind: "catalog"; ingredientId: number | string }
  | { kind: "custom" };

/* --------------------------- Core line + recipe --------------------------- */

export type AmountInput<U extends string> = {
  value: NumericInputString;
  unit: U;
};

/**
 * basis says which side is authoritative.
 * - When the user edits weight: basis="weight" and volume is derived
 * - When the user edits volume: basis="volume" and weight is derived
 */
export type IngredientLineAmounts = {
  weight: AmountInput<WeightUnit>;
  volume: AmountInput<VolumeUnit>;
  basis: "weight" | "volume";
};

export type IngredientLine = {
  /** Stable drag-and-drop / UI identity, generated on the client. */
  lineId: string;
  /** What the user sees in the UI. */
  name: string;
  /** Optional link to the ingredient catalog; the name is stored either way. */
  ref: IngredientRef;
  /** Used for grouping and logic ("water", "sugar", "fruit", ...). */
  category: string;
  /** Editable; stored as a string for input friendliness. */
  brix: NumericInputString;
  /** Primary vs secondary additions (backsweetening and so on). */
  secondary: boolean;
  /** The two user-editable inputs and their units. */
  amounts: IngredientLineAmounts;
};

export type RecipeUnitDefaults = {
  weight: WeightUnit;
  volume: VolumeUnit;
};

export type NormalizedIngredientLine = {
  lineId: string;
  secondary: boolean;
  category: string;
  sg: number; // derived from brix
  brix: number; // parsed numeric brix
  weightKg: number; // canonical
  volumeL: number; // canonical
};

/* ------------------------------- Additives ------------------------------- */

export type AdditiveAmountDim = "weight" | "volume" | "count" | "unknown";
export type AdditiveLine = {
  lineId: string;
  name: string;
  amount: NumericInputString;
  unit: string;
  /** The user typed the amount. */
  amountTouched: boolean;
  amountDim: AdditiveAmountDim;
};

/* ------------------------------ Stabilizers ------------------------------ */

export type StabilizerType = "kmeta" | "nameta";

export type Stabilizers = {
  adding: boolean;
  takingPh: boolean;
  phReading: string;
  type: StabilizerType;
};

/* --------------------------------- Notes -------------------------------- */

export type NoteLine = {
  lineId: string;
  content: [string, string];
};

export type Notes = {
  primary: NoteLine[];
  secondary: NoteLine[];
};

/* ----------------------------- RecipeData ----------------------------- */

export type RecipeLossAdjustment = {
  enabled: boolean;
  mode: "estimated" | "manual";
  percentage: number;
  /** Optional manual allowance for volume lost after secondary additions. */
  secondary?: {
    enabled: boolean;
    percentage: number;
  };
};

/**
 * The object stored as JSON. It holds only user-editable inputs; OG, ABV,
 * offsets and so on are calculated at runtime.
 */
export type RecipeData = {
  version: 2;
  unitDefaults: RecipeUnitDefaults;
  ingredients: IngredientLine[];
  /** User-editable target FG input. */
  fg: NumericInputString;
  additives: AdditiveLine[];
  stabilizers: Stabilizers;
  notes: Notes;
  nutrients?: NutrientData;
  /** Omitted on existing recipes; omission means loss adjustment is off. */
  lossAdjustment?: RecipeLossAdjustment;
  /** Room for future flags without breaking parsing. */
  flags?: {
    advanced?: boolean;
    private?: boolean;
  };
};

/* --------------------------- Blank / initial data -------------------------- */

export type IngredientLinePatch = Partial<Omit<IngredientLine, "amounts">> & {
  amounts?: Partial<IngredientLineAmounts>;
};

export const createBlankIngredientLine = (
  createLineId: CreateLineId,
  defaults: RecipeUnitDefaults,
  patch?: IngredientLinePatch
): IngredientLine => ({
  lineId: patch?.lineId ?? createLineId(),
  name: patch?.name ?? "",
  ref: patch?.ref ?? { kind: "custom" },
  category: patch?.category ?? "water",
  brix: patch?.brix ?? "0",
  secondary: patch?.secondary ?? false,
  amounts: {
    weight: {
      value: patch?.amounts?.weight?.value ?? "0",
      unit: patch?.amounts?.weight?.unit ?? defaults.weight
    },
    volume: {
      value: patch?.amounts?.volume?.value ?? "0.000",
      unit: patch?.amounts?.volume?.unit ?? defaults.volume
    },
    basis: patch?.amounts?.basis ?? "weight"
  }
});

export const createBlankAdditiveLine = (
  createLineId: CreateLineId
): AdditiveLine => ({
  lineId: createLineId(),
  name: "",
  amount: "",
  unit: "g",
  amountTouched: false,
  amountDim: "weight"
});

export const createBlankNoteLine = (createLineId: CreateLineId): NoteLine => ({
  lineId: createLineId(),
  content: ["", ""]
});

export const createInitialRecipeData = (
  createLineId: CreateLineId,
  defaults: RecipeUnitDefaults = { weight: "lb", volume: "gal" }
): RecipeData => ({
  version: 2,
  unitDefaults: defaults,
  ingredients: [
    createBlankIngredientLine(createLineId, defaults, {
      name: "Water",
      category: "water",
      brix: "0.00",
      ref: { kind: "custom" },
      amounts: { basis: "volume" } // water is usually driven by volume
    }),
    createBlankIngredientLine(createLineId, defaults, {
      name: "Honey",
      category: "sugar",
      brix: "79.60",
      ref: { kind: "custom" },
      amounts: { basis: "weight" } // honey is often driven by weight
    })
  ],
  fg: "0.996",
  additives: [createBlankAdditiveLine(createLineId)],
  stabilizers: {
    adding: false,
    takingPh: false,
    phReading: "3.6",
    type: "kmeta"
  },
  notes: {
    primary: [createBlankNoteLine(createLineId)],
    secondary: [createBlankNoteLine(createLineId)]
  },
  nutrients: initialNutrientData()
});
