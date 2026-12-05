import { z } from "zod";
import { bjcpGroupSchema, bjcpStyleSchema } from "./styles";
const text = z.string().trim().min(1).max(500);
const name = z.string().trim().min(1).max(160);
export const bjcpProminenceSchema = z.enum(["none", "background", "noticeable", "dominant", "unknown"]);
const prominence = bjcpProminenceSchema.default("unknown");
export const bjcpIngredientInputSchema = z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("catalog"), bjcpIngredientId: z.uuid(), prominence }).strict(),
    z.object({ kind: z.literal("custom"), name, group: bjcpGroupSchema.nullable(), prominence }).strict(),
]);
export const bjcpClassificationInputSchema = z.object({
    contractVersion: z.literal(1),
    edition: z.literal("2026"),
    ingredients: z.array(bjcpIngredientInputSchema).max(50),
    compositionComplete: z.boolean().nullable().default(null),
    attributes: z.object({
        sweetness: z.enum(["dry", "semi_sweet", "sweet"]).nullable().default(null),
        carbonation: z.enum(["still", "petillant", "sparkling"]).nullable().default(null),
        strength: z.enum(["hydromel", "standard", "sack"]).nullable().default(null),
        abvPercent: z.number().min(0).max(100).nullable().default(null),
    }).strict().default({ sweetness: null, carbonation: null, strength: null, abvPercent: null }),
    honeyVarieties: z.array(name).max(20).default([]),
    caramelizedHoney: z.object({ used: z.boolean(), prominence }).strict().optional(),
    aging: z.object({
        woodCharacter: prominence,
        priorContentsCharacter: prominence,
        woodType: name.optional(),
        barrelType: name.optional(),
        priorContents: name.optional(),
    }).strict().optional(),
    polish: z.object({
        intended: z.boolean().default(false).describe("True when explicitly described as Polish mead; preserve on follow-ups even when the variety or distinctive character is unknown."),
        variety: z.enum(["czworniak", "trojniak", "dwojniak", "poltorak"]).nullable().default(null),
        waterVolumesPerHoneyVolume: z.number().positive().max(100).nullable().default(null),
        ageMonths: z.number().nonnegative().max(1200).nullable().default(null),
        distinctiveCharacter: z.boolean().nullable().default(null),
        traditionalIngredients: z.boolean().nullable().default(null),
        fruitJuiceReplacesWaterPercent: z.number().min(0).max(100).nullable().default(null),
    }).strict().optional(),
    otherProcesses: z.array(z.object({ description: text, experimental: z.boolean().nullable(), prominence }).strict()).max(20).default([]),
    experimentalDescription: text.optional(),
    heat: z.enum(["none", "mild", "medium", "hot"]).optional(),
    allergens: z.object({ known: z.array(name).max(50), complete: z.boolean() }).strict().default({ known: [], complete: false }),
}).strict();
export type BjcpClassificationInput = z.input<typeof bjcpClassificationInputSchema>;
export type BjcpFacts = z.output<typeof bjcpClassificationInputSchema>;
export const bjcpCatalogRowSchema = z.object({
    id: z.uuid(), label: name.nullable(), value: name.nullable(),
    status: z.enum(["reviewed", "unknown", "ambiguous", "process"]),
    group: bjcpGroupSchema.nullable(),
    processKind: z.enum(["bochet", "barrel", "ice_concentration", "smoke", "unusual_fermentation"]).nullable(),
    sourceUrl: z.url().nullable(), notes: z.string().max(1000).nullable(),
});
export type BjcpCatalogRow = z.infer<typeof bjcpCatalogRowSchema>;
export const bjcpCatalogSchema = z.object({
    contractVersion: z.literal(1), edition: z.literal("2026"), catalogVersion: name,
    ingredients: z.array(bjcpCatalogRowSchema).max(1000),
});
export type BjcpCatalog = z.infer<typeof bjcpCatalogSchema>;
const question = z.object({ path: z.string(), code: z.string(), question: z.string() });
const declaration = z.object({ field: z.string(), value: z.string(), sourcePaths: z.array(z.string()) });
export const bjcpClassificationResultSchema = z.object({
    contractVersion: z.literal(1), edition: z.literal("2026"), rulesVersion: z.string(), catalogVersion: z.string(),
    status: z.enum(["classified", "needs_clarification"]),
    recommendation: bjcpStyleSchema.nullable(), baseStyle: bjcpStyleSchema.nullable(),
    alternatives: z.array(bjcpStyleSchema),
    reasons: z.array(z.object({ code: z.string(), explanation: z.string() })),
    sources: z.array(z.url()), questions: z.array(question), missingDeclarations: z.array(question), caveats: z.array(z.string()),
    entry: z.object({
        attributes: bjcpClassificationInputSchema.shape.attributes,
        requiredAdditionalInformation: z.array(declaration), optionalInformation: z.array(declaration),
        allergenInformation: z.object({ known: z.array(z.string()), complete: z.boolean() }),
    }),
});
export type BjcpClassificationResult = z.infer<typeof bjcpClassificationResultSchema>;
