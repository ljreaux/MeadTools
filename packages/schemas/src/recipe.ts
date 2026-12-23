import { z } from "zod";
import { nutrientDataV2Schema } from "./nutrient";

export const weightUnitSchema = z.enum(["kg", "g", "lb", "oz"]);
export const volumeUnitSchema = z.enum([
  "L",
  "mL",
  "gal",
  "qt",
  "pt",
  "fl_oz",
  "imp_gal",
  "imp_qt",
  "imp_pt",
  "imp_fl_oz"
]);

export const ingredientReferenceSchema = z.union([
  z.object({
    kind: z.literal("catalog"),
    ingredientId: z.union([z.number(), z.string()])
  }),
  z.object({
    kind: z.literal("custom")
  })
]);

export const ingredientLineAmountsSchema = z.object({
  weight: z.object({ value: z.string(), unit: weightUnitSchema }),
  volume: z.object({ value: z.string(), unit: volumeUnitSchema }),
  basis: z.enum(["weight", "volume"])
});
export const ingredientLineSchema = z.object({
  lineId: z.string(),
  name: z.string(),
  ref: ingredientReferenceSchema,
  category: z.string(),
  brix: z.string(),
  secondary: z.boolean(),
  amounts: ingredientLineAmountsSchema
});

export const additiveAmountDimSchema = z.enum([
  "weight",
  "volume",
  "count",
  "unknown"
]);
export const additiveLineSchema = z.object({
  lineId: z.string(),
  name: z.string(),
  amount: z.string(),
  unit: z.string(),
  amountTouched: z.boolean(),
  amountDim: additiveAmountDimSchema
});

export const noteLineSchema = z.object({
  lineId: z.string(),
  content: z.tuple([z.string(), z.string()])
});
export const recipeUnitDefaultsSchema = z.object({
  weight: weightUnitSchema,
  volume: volumeUnitSchema
});
export const stabilizersSchema = z.object({
  adding: z.boolean(),
  takingPh: z.boolean(),
  phReading: z.string(),
  type: z.enum(["kmeta", "nameta"])
});
export const notesSchema = z.object({
  primary: z.array(noteLineSchema),
  secondary: z.array(noteLineSchema)
});

export const recipeLossAdjustmentSchema = z.object({
  enabled: z.boolean(),
  mode: z.enum(["estimated", "manual"]),
  percentage: z.number().finite().min(0).lt(100),
  secondary: z.object({
    enabled: z.boolean(),
    percentage: z.number().finite().min(0).lt(100)
  }).optional()
});

export const recipeDataV2Schema = z.object({
  version: z.literal(2),
  unitDefaults: recipeUnitDefaultsSchema,
  ingredients: z.array(ingredientLineSchema),
  fg: z.string(),
  additives: z.array(additiveLineSchema),
  stabilizers: stabilizersSchema,
  notes: notesSchema,
  nutrients: nutrientDataV2Schema.optional(),
  // Older recipes and brew snapshots intentionally have no loss setting.
  lossAdjustment: recipeLossAdjustmentSchema.optional(),
  flags: z
    .object({
      advanced: z.boolean().optional(),
      private: z.boolean().optional()
    })
    .optional()
});

/**
 * The stored recipe: only what the brewer entered. OG, ABV, offsets and so on
 * are calculated from it. Every app and package uses these types.
 */
export type RecipeDataV2 = z.infer<typeof recipeDataV2Schema>;
export type RecipeData = RecipeDataV2;
export type RecipeUnitDefaults = z.infer<typeof recipeUnitDefaultsSchema>;
export type RecipeLossAdjustment = z.infer<typeof recipeLossAdjustmentSchema>;
/** `lineId` is made on the client; `basis` says which amount the brewer set. */
export type IngredientLine = z.infer<typeof ingredientLineSchema>;
export type IngredientLineAmounts = z.infer<typeof ingredientLineAmountsSchema>;
/** Whether the ingredient was picked from the catalog or typed. */
export type IngredientRef = z.infer<typeof ingredientReferenceSchema>;
export type AmountInput<U extends string> = { value: string; unit: U };
/** `amountTouched` means the brewer typed the amount. */
export type AdditiveLine = z.infer<typeof additiveLineSchema>;
export type AdditiveAmountDim = z.infer<typeof additiveAmountDimSchema>;
export type Stabilizers = z.infer<typeof stabilizersSchema>;
export type StabilizerType = Stabilizers["type"];
export type NoteLine = z.infer<typeof noteLineSchema>;
export type Notes = z.infer<typeof notesSchema>;
export type WeightUnit = z.infer<typeof weightUnitSchema>;
/** `gal`, `qt`, `pt` and `fl_oz` are US measures. */
export type VolumeUnit = z.infer<typeof volumeUnitSchema>;

export function isRecipeDataV2(value: unknown): value is RecipeDataV2 {
  return recipeDataV2Schema.safeParse(value).success;
}

export function getRecipeDataV2ValidationIssues(value: unknown) {
  const result = recipeDataV2Schema.safeParse(value);

  if (result.success) return null;

  return result.error.issues;
}
