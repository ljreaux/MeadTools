import { initialNutrientData } from "@meadtools/core/nutrients";
import type {
  AdditiveLine,
  IngredientLine,
  IngredientLineAmounts,
  NoteLine,
  RecipeData,
  RecipeUnitDefaults
} from "@meadtools/schemas/recipe";

/** Creates a stable, client-side id for an ingredient, additive or note line. */
export type CreateLineId = () => string;

/* ----------------------------- Recipe types ----------------------------- */

// The stored recipe is described once, by the schemas that validate it.
export type {
  AdditiveAmountDim,
  AdditiveLine,
  AmountInput,
  IngredientLine,
  IngredientLineAmounts,
  IngredientRef,
  NoteLine,
  Notes,
  RecipeData,
  RecipeLossAdjustment,
  RecipeUnitDefaults,
  Stabilizers,
  StabilizerType,
  VolumeUnit,
  WeightUnit
} from "@meadtools/schemas/recipe";
export type { NormalizedIngredientLine } from "@meadtools/core/recipe";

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
  dosage: number | string;
  unit: string;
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

/** The units a new recipe starts in: metric, or US for everyone else. */
export const recipeUnitDefaults = (metric: boolean): RecipeUnitDefaults =>
  metric ? { weight: "kg", volume: "L" } : { weight: "lb", volume: "gal" };
