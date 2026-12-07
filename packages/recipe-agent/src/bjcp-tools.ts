import { z } from "zod";
import { bjcpFactExtractionInstructions, bjcpClassificationInputSchema, bjcpStyles, bjcpStyleCodeSchema, classifyBjcpMead, presentBjcpClassification, searchBjcpIngredients, type BjcpCatalog, type BjcpClassificationResult } from "@meadtools/bjcp-domain";
export const bjcpCategoryInstructions = bjcpFactExtractionInstructions + " For BJCP category recommendations call classify_bjcp_mead for edition 2026. Use its returned category, qualifications, and questions as the authority, and copy official URLs exactly; explain the supporting ingredients and facts in your own words when asked why; never override needs_clarification with a guessed category or create a style URL. Keep entry declarations separate from category selection. Unknown composition is allowed for a qualified best fit; compositionComplete=false means explicitly missing additions. Leave sensory facts unknown unless supplied; do not infer sweetness from gravity or ABV, aging character from barrel residence, or Polish intent from a recipe ratio. When the user explicitly says Polish mead, set polish.intended=true even if its variety and sensory character are unknown; keep that intent and all earlier ingredients across follow-ups until the user corrects them. Juice replacing water counts toward the liquid-to-honey ratio, and all-juice means 100% water replacement. Do not infer Polish intent from a ratio alone. Omit aging entirely unless wood or barrel use was explicitly stated; vanilla is a spice, not evidence of wood aging. Unknown unlisted additions mean compositionComplete=null, not false. When the user refers to their named mead or recipe, first search their saved recipes and retrieve the matching recipe with get_recipe when account reads are available. Classify the retrieved ingredients, additives, and stated processes, never the recipe title alone. If a name search is empty, try a shorter distinctive term or browse a bounded recipe page before concluding it is unavailable; do not invent missing ingredients. If the recipe remains unavailable or account reads are unavailable, explain that and ask for the ingredients before classifying. For saved-recipe classification and explanations, use those returned recipe facts; no wiki research or recipe rebuilding is needed. Search ingredients with edition=2026 for BJCP UUIDs; empty-input search is a separate brewing catalog. Reviewed ingredient groups override guesses. Distinguish actual fruit additions from honey variety/aromas. Use group:null for genuinely unresolved ingredient identity, not merely a missing catalog entry. Tools classify only 2026 and never change saved records.";
/** Narrow category-only turns; recipe-building and process requests keep their full tools. */
export function isBjcpCategoryRequest(messages: readonly { role: string; content: string }[]): boolean {
    const explicit = /\b(?:bjcp|categor(?:y|ies)|classif(?:y|ication))\b/i;
    const broaderRequest = /\b(?:build|create|design|draft|troubleshoot|nutrient|schedule)\b/i;
    const explanation = /^(?:(?:but\s+)?why|how so|(?:can|could) you explain(?: that)?|explain(?: that)?)[?.!]*$/i;
    let category = false;
    for (const message of messages) {
        if (message.role !== "user") continue;
        const text = message.content.trim();
        if (broaderRequest.test(text)) category = false;
        else if (explicit.test(text)) category = true;
        else category = category && text.length < 500 && (explanation.test(text) ||
            /\b(?:polish|honey|juice|parts?|vanilla|cherry|added|nothing else|that mead)\b/i.test(text));
    }
    return category;
}
export const bjcpCategoryReadToolNames: readonly string[] = ["classify_bjcp_mead", "lookup_bjcp_styles", "search_ingredients", "list_recipes", "get_recipe", "list_brews", "get_brew", "search_public_recipes", "get_public_recipe"];
export type BjcpCatalogLookup = () => Promise<BjcpCatalog>;
export const bjcpToolNames = ["classify_bjcp_mead", "lookup_bjcp_styles"] as const;
export type BjcpToolName = typeof bjcpToolNames[number];
export const isBjcpTool = (name: string): name is BjcpToolName => bjcpToolNames.some(x => x === name);
export const bjcpStyleLookupInputSchema = z.object({ edition: z.literal("2026"), code: bjcpStyleCodeSchema.optional() }).strict();
export const bjcpIngredientSearchInputSchema = z.object({ edition: z.literal("2026"), query: z.string().trim().max(160).optional(), limit: z.number().int().min(1).max(20).default(10) }).strict();
export const bjcpToolDefinitions = [
    { name: "classify_bjcp_mead" as const,
        description: "Recommend a 2026 BJCP mead category with official links from deterministic rules. Use the returned answer, including qualifications/questions and exact links. Resolve BJCP UUIDs with search_ingredients edition=2026; brewing integer IDs are different. Report unknown sensory facts as unknown. Omit unmentioned optional Polish/aging/process data. Unknown composition is allowed; false means explicitly missing additions. Never select a category from model memory or confuse 2015 style codes with 2026.",
        parameters: bjcpClassificationInputSchema.toJSONSchema({ io: "input" }) as Record<string, unknown> },
    { name: "lookup_bjcp_styles" as const,
        description: "Look up official 2026 BJCP mead style links and separate entry requirements. This does not classify a mead.",
        parameters: bjcpStyleLookupInputSchema.toJSONSchema({ io: "input" }) as Record<string, unknown> },
];
export const bjcpAgentTools = bjcpToolDefinitions.map(tool => ({ name: tool.name, description: tool.description, inputSchema: tool.name === "classify_bjcp_mead" ? bjcpClassificationInputSchema : bjcpStyleLookupInputSchema }));
export type BjcpToolExecution = {
    status: "ok";
    answer?: string;
    result: BjcpClassificationResult | {
        edition: "2026";
        styles: typeof bjcpStyles[keyof typeof bjcpStyles][];
    } | {
        kind: "bjcp";
        edition: "2026";
        catalogVersion: string;
        ingredients: BjcpCatalog["ingredients"];
    };
} | {
    status: "invalid_input";
    issues: string[];
} | {
    status: "error";
    message: string;
};
export async function executeBjcpTool(name: string, input: unknown, lookup?: BjcpCatalogLookup): Promise<BjcpToolExecution> {
    const schema = name === "classify_bjcp_mead" ? bjcpClassificationInputSchema : name === "lookup_bjcp_styles" ? bjcpStyleLookupInputSchema : bjcpIngredientSearchInputSchema;
    const parsed = schema.safeParse(input);
    if (!parsed.success)
        return { status: "invalid_input", issues: parsed.error.issues.map(x => `${x.path.join(".")}: ${x.message}`) };
    if (name === "lookup_bjcp_styles") {
        const request = bjcpStyleLookupInputSchema.parse(input);
        return { status: "ok", result: { edition: "2026", styles: request.code ? [bjcpStyles[request.code]] : Object.values(bjcpStyles) } };
    }
    if (!lookup)
        return { status: "error", message: "BJCP catalog is unavailable." };
    try {
        const catalog = await lookup();
        if (name === "classify_bjcp_mead") {
            const result = classifyBjcpMead(input, catalog);
            return { status: "ok", result, answer: presentBjcpClassification(result).answer };
        }
        const request = bjcpIngredientSearchInputSchema.parse(input);
        return { status: "ok", result: { kind: "bjcp", edition: "2026", catalogVersion: catalog.catalogVersion,
                ingredients: searchBjcpIngredients(request.query ?? "", catalog, request.limit) } };
    }
    catch {
        return { status: "error", message: "BJCP catalog is unavailable." };
    }
}
