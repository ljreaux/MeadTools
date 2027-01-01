export * from "./brew-images";
export * from "./inventory";
export { nutrientDataV2Schema, recipeDataV2Schema } from "@meadtools/schemas";
export * from "./catalog";
export * from "./chat";
export * from "./credits";
export * from "./premium";
export * from "./mcp";
export * from "./oauth";
export * from "./auth";
export * from "./recipes";
export * from "./brews";
export * from "./equipment";
export * from "./admin";
export * from "./hydrometers";
export * from "./foundation";
export * from "./routes";
export * from "./release-emails";
import { z } from "zod";
import { recipeDataV2Schema, volumeUnitSchema } from "@meadtools/schemas";

const nutrientAmountsByKeyNumberSchema = z.object({
  fermO: z.number(),
  fermK: z.number(),
  dap: z.number(),
  other: z.number(),
});

export const recipeDerivedStateResponseSchema = z.object({
  gravity: z.object({
    ogPrimary: z.number(),
    backsweetenedFg: z.number(),
    totalForAbv: z.number(),
  }),
  volume: z.object({
    unit: volumeUnitSchema,
    primary: z.number(),
    secondary: z.number(),
    total: z.number(),
    primaryL: z.number(),
    postLossPrimaryL: z.number(),
    lossL: z.number(),
    lossPercentage: z.number(),
    secondaryL: z.number(),
    totalL: z.number(),
    secondaryLossL: z.number(),
    secondaryLossPercentage: z.number(),
    bottlingL: z.number(),
  }),
  alcohol: z.object({
    abv: z.number(),
    delle: z.number(),
  }),
  stabilizers: z.object({
    sorbate: z.number(),
    sulfite: z.number(),
    campden: z.number(),
  }),
  nutrients: z.object({
    targetYanPpm: z.number(),
    remainingYanPpm: z.number(),
    numberOfAdditions: z.number(),
    nutrientAdditions: z.object({
      totalGrams: nutrientAmountsByKeyNumberSchema,
      perAddition: nutrientAmountsByKeyNumberSchema,
    }),
    providedYanPpm: nutrientAmountsByKeyNumberSchema,
    goFerm: z.object({
      amount: z.number(),
      water: z.number(),
    }),
  }),
});

export const recipeDerivedStateResponseBodySchema = z.object({
  recipeData: recipeDataV2Schema,
  derived: recipeDerivedStateResponseSchema,
});
export * from "./inventory-costs";
export * from "./bjcp";
export * from "./account-deletion";
