import { bjcpAgentTools, bjcpToolDefinitions, bjcpToolNames, executeBjcpTool, isBjcpTool, type BjcpCatalogLookup, type BjcpToolExecution, type BjcpToolName } from "./bjcp-tools";
export * from "./bjcp-tools";
import {
  publicReadAgentTools,
  publicReadToolDefinitions,
  publicReadToolNames,
  isPublicReadTool,
  executePublicReadTool,
  type PublicReadAdapter,
  type PublicReadName
} from "./public-reads";
export * from "./public-reads";
import {
  calculatorTools,
  calculatorToolDefinitions,
  hostedCalculatorToolDefinitions,
  calculatorToolNames,
  isCalculatorTool,
  isHostedCalculatorTool,
  executeCalculatorTool,
  type CalculatorToolName
} from "./calculator-tools";
export * from "./calculator-tools";
import {
  accountReadToolDefinitions,
  accountReadAgentTools,
  executeAccountReadTool,
  type AccountReadAdapter,
  type AccountReadName
} from "./account-reads";
import {
  isMcpAccountReadTool,
  mcpAccountReadToolNames
} from "./mcp-permissions";
import {
  buildRecipeDraft,
  buildRecipeDraftInputSchema,
  calculateGravityTarget,
  calculateGravityTargetInputSchema,
  explainRecipe,
  explainRecipeInputSchema,
  type BuildRecipeDraftInput,
  type ChatbotRecipeWorkflowResult
} from "@meadtools/recipe-workflows";
import {
  fetchWikiPage,
  normalizeWikiUrl,
  searchWikiIndex,
  type WikiFetcher,
  type WikiPageContent,
  type WikiSearchResult
} from "@meadtools/wiki-knowledge";
import {
  brewActionStages,
  createBrewActionProposal,
  type BrewActionProposal,
  type BrewActionTarget
} from "@meadtools/brew-domain/action-proposal";
import { z } from "zod";
import { mcpToolDescriptions } from "./mcp-descriptions";

export { hostedAgentPolicy, hostedPhotoInstruction } from "./policy";

export type RecipeAgentToolName =
  | "build_recipe_draft"
  | "explain_recipe"
  | "record_recipe_plan";

export type RecipeAgentTool = {
  name: RecipeAgentToolName;
  description: string;
  inputSchema: {
    safeParse: (input: unknown) => { success: boolean };
  };
  execute: (input: unknown) => ChatbotRecipeWorkflowResult;
};

/**
 * Provider-neutral definitions for a future hosted model adapter. The adapter
 * may expose these as provider tools, but authoritative recipe work stays in
 * @meadtools/recipe-workflows.
 */
export const recipeAgentTools: readonly RecipeAgentTool[] = [
  {
    name: "build_recipe_draft",
    description:
      "Create or revise an unsaved MeadTools recipe draft using the shared calculation engine. Use it as soon as the brewer explicitly requests a draft and their details plus accepted defaults are sufficient; it returns only the high-impact missing inputs when a calculation cannot yet be completed. Every nonfermentable flavor or process addition belongs in additives, not ingredients. An additive needs an amount and a recipe-builder unit. When its dose is not supplied, first use search_additives to look for a canonical unit and standard dose. If neither the brewer nor the catalog provides a reliable dose, do not complete the draft: make a concrete plain-language suggestion and ask the brewer to confirm it.",
    inputSchema: buildRecipeDraftInputSchema,
    execute: buildRecipeDraft
  },
  {
    name: "explain_recipe",
    description:
      "Return fresh calculation-engine facts that explain one aspect of an active recipe draft without modifying it.",
    inputSchema: explainRecipeInputSchema,
    execute: explainRecipe
  }
];

const gravityTargetToolName = "calculate_gravity_target" as const;
const prepareBrewActionToolName = "prepare_brew_action" as const;
const recordRecipePlanToolName = "record_recipe_plan" as const;

const recordRecipePlanInputSchema = z
  .object({
    plan: buildRecipeDraftInputSchema
  })
  .strict();

/**
 * Persists a reviewable, partial recipe direction without calculating a
 * recipe. The agent calls it when it proposes data-backed defaults and before
 * asking the brewer to accept them.
 */
export const recordRecipePlanAgentTool = {
  name: recordRecipePlanToolName,
  description:
    "Optionally record a partial MeadTools recipe plan while the brewer is still exploring choices. This does not calculate or create a recipe; it preserves a proposed direction for a later draft or revision. Do not use it instead of build_recipe_draft when the brewer explicitly asks for a draft and enough details are available.",
  inputSchema: recordRecipePlanInputSchema
};

export type GravityTargetAgentTool = {
  name: typeof gravityTargetToolName;
  description: string;
  inputSchema: {
    safeParse: (input: unknown) => { success: boolean };
  };
  execute: (input: unknown) => ReturnType<typeof calculateGravityTarget>;
};

export const gravityTargetAgentTool: GravityTargetAgentTool = {
  name: gravityTargetToolName,
  description:
    "Use MeadTools' shared calculation engine to find an original-gravity target from an ABV target and planned final gravity, with an optional extra OG-point offset.",
  inputSchema: calculateGravityTargetInputSchema,
  execute: calculateGravityTarget
};

export function executeGravityTargetAgentTool(input: unknown) {
  return {
    status: "ok" as const,
    result: gravityTargetAgentTool.execute(input)
  };
}

const actionEntryBaseSchema = z.object({
  datetime: z.string().datetime().optional(),
  title: z.string().trim().min(1).max(160).optional(),
  note: z.string().trim().min(1).max(2_000).optional()
});

const brewActionEntryInputSchema = z.discriminatedUnion("type", [
  actionEntryBaseSchema.extend({
    type: z.enum(["NOTE", "TASTING", "ISSUE"]),
    note: z.string().trim().min(1).max(2_000)
  }),
  actionEntryBaseSchema.extend({
    type: z.literal("ADDITION"),
    data: z.object({
      kind: z.enum(["INGREDIENT", "NUTRIENT", "YEAST", "OTHER"]),
      name: z.string().trim().min(1).max(160),
      amount: z.number().positive().optional(),
      unit: z.string().trim().min(1).max(30).optional()
    })
  }),
  actionEntryBaseSchema.extend({
    type: z.literal("GRAVITY"),
    gravity: z.number().min(0.9).max(1.3),
    data: z
      .object({
        readingRole: z.enum(["OG", "FG", "GENERAL"]).optional(),
        source: z.literal("measured").optional()
      })
      .optional()
  }),
  actionEntryBaseSchema.extend({
    type: z.literal("TEMPERATURE"),
    temperature: z.number().min(-50).max(150),
    temp_units: z.enum(["C", "F"])
  }),
  actionEntryBaseSchema.extend({
    type: z.literal("PH"),
    data: z.object({ ph: z.number().min(0).max(14) })
  }),
  actionEntryBaseSchema.extend({
    type: z.literal("VOLUME"),
    data: z.object({
      liters: z.number().positive(),
      displayValue: z.number().positive().optional(),
      displayUnit: z.string().trim().min(1).max(30).optional(),
      startingLiters: z.number().positive().optional()
    })
  }),
  actionEntryBaseSchema.extend({
    type: z.literal("STAGE_CHANGE"),
    stage_to: z.enum(brewActionStages)
  })
]);

export type BrewActionAgentTool = {
  name: typeof prepareBrewActionToolName;
  description: string;
  inputSchema: typeof brewActionEntryInputSchema;
};

/**
 * This tool validates only an action draft. A trusted adapter binds it to the
 * successfully retrieved owned brew; the model cannot inject a target ID.
 */
export const prepareBrewActionAgentTool: BrewActionAgentTool = {
  name: prepareBrewActionToolName,
  description:
    "Prepare a reviewable action for the owned brew just retrieved with get_brew. Use only after get_brew returned the owned brew in this turn and only when the user asks to log or make a specific brew change. It creates no entry and changes nothing. Provide the exact entry payload for a note, addition, measurement, volume reading, or stage change; use the documented uppercase type values. Do not include a brew ID, client ID, recipe ID, or device action.",
  inputSchema: brewActionEntryInputSchema
};

export type BrewActionAgentToolExecution =
  | { status: "ok"; result: BrewActionProposal }
  | { status: "invalid_input"; issues: string[] }
  | { status: "error"; message: string };

export function executePrepareBrewActionTool(
  input: unknown,
  target: BrewActionTarget | undefined
): BrewActionAgentToolExecution {
  const parsed = brewActionEntryInputSchema.safeParse(
    normalizeBrewActionInput(input)
  );
  if (!parsed.success) return invalidInput(parsed.error.issues);
  if (!target) {
    return {
      status: "error",
      message: "Read the owned brew with get_brew before preparing an action."
    };
  }
  return {
    status: "ok",
    result: createBrewActionProposal(target, parsed.data)
  };
}

/**
 * Tool definitions communicate uppercase persisted entry types, but a model
 * can still return the same enum value in natural lowercase. Normalize only
 * that enum boundary before validation; all payload fields remain subject to
 * the strict action schema.
 */
function normalizeBrewActionInput(input: unknown): unknown {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return input;
  }
  let record = input as Record<string, unknown>;
  for (const key of ["entry", "action", "payload"]) {
    const nested = record[key];
    if (
      typeof nested === "object" &&
      nested !== null &&
      !Array.isArray(nested) &&
      typeof record.type !== "string"
    ) {
      record = nested as Record<string, unknown>;
      break;
    }
  }
  const type = record.type ?? record.entryType ?? record.entry_type;
  if (typeof type === "string") {
    return {
      ...record,
      type: type
        .trim()
        .toUpperCase()
        .replace(/[\s-]+/g, "_")
    };
  }
  // A note has no ambiguous numeric or nested payload shape. This only
  // repairs a missing model discriminator; Zod still validates the note.
  if (typeof record.note === "string") {
    return { ...record, type: "NOTE" };
  }
  return record;
}

export type RecipeAgentToolExecution =
  | { status: "ok"; result: ChatbotRecipeWorkflowResult }
  | { status: "unknown_tool"; toolName: string };

export type RecordRecipePlanAgentToolExecution =
  | { status: "ok"; result: { status: "plan"; plan: BuildRecipeDraftInput } }
  | { status: "invalid_input"; issues: string[] };

export function executeRecipeAgentTool(
  toolName: string,
  input: unknown
): RecipeAgentToolExecution {
  const tool = recipeAgentTools.find(
    (candidate) => candidate.name === toolName
  );
  if (!tool) return { status: "unknown_tool", toolName };

  return { status: "ok", result: tool.execute(input) };
}

export function executeRecordRecipePlanAgentTool(
  input: unknown
): RecordRecipePlanAgentToolExecution {
  const parsed = recordRecipePlanInputSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error.issues);
  return { status: "ok", result: { status: "plan", plan: parsed.data.plan } };
}

const wikiSearchInputSchema = z.object({
  query: z.string().trim().min(2).max(500),
  limit: z.number().int().min(1).max(10).optional()
});

const wikiFetchInputSchema = z.object({
  url: z.string().trim().min(1).max(2_000)
});

// Accept legacy query fields but intentionally ignore them: the model now
// receives the complete compact catalog and performs the semantic selection.
const ingredientCatalogInputSchema = z.object({}).passthrough();

const yeastSearchInputSchema = z.object({
  query: z.string().trim().min(2).max(160),
  limit: z.number().int().min(1).max(10).optional()
});

export type CatalogIngredient = {
  id: number;
  name: string;
  category: string;
  brix: number;
};

/**
 * The ingredient catalog is intentionally small (under 200 entries). A recipe
 * agent receives the complete compact list, selects the best semantic match,
 * and then uses that entry's authoritative fields in the draft workflow.
 */
export type IngredientLookup = () => Promise<CatalogIngredient[]>;
export type CatalogAdditive = {
  id: string;
  name: string;
  /** The catalog's standard amount per US gallon. */
  dosagePerGallon: number;
  unit: string;
};
export type AdditiveLookup = () => Promise<CatalogAdditive[]>;
export type CatalogYeast = {
  id: number;
  brand: string;
  name: string;
  nitrogenRequirement: "Very Low" | "Low" | "Medium" | "High" | "Very High";
  tolerance: number | undefined;
  lowTemperature: number | undefined;
  highTemperature: number | undefined;
};

export type YeastLookup = (
  query: string,
  limit: number
) => Promise<CatalogYeast[]>;
export type CatalogAgentToolName =
  | "search_ingredients"
  | "search_additives"
  | "search_yeasts";
export type CatalogAgentToolExecution =
  | {
      status: "ok";
      result: CatalogIngredient[] | CatalogAdditive[] | CatalogYeast[];
    }
  | { status: "invalid_input"; issues: string[] }
  | { status: "error"; message: string };

export const ingredientSearchAgentTool = {
  name: "search_ingredients" as const,
  description:
    "For any recipe, call with empty input {} to return the complete compact MeadTools ingredient catalog (under 200 entries) with canonical name, category, catalog ID, and Brix. Use it once before drafting or checking a recipe with a named fermentable ingredient other than water or honey. Only for BJCP classification, pass edition=2026 and optional query/limit to discover BJCP UUIDs and versioned groups (not brewing integer IDs); those results have no Brix. Do not use it for culinary or process additions such as spices, vanilla, cocoa nibs, oak, tea, tannin, enzymes, or finings. Choose the best semantic match yourself from the returned list, including plural, regional, or descriptive wording, and use its returned values exactly.",
  inputSchema: ingredientCatalogInputSchema
};

export const yeastSearchAgentTool = {
  name: "search_yeasts" as const,
  description:
    "Search the MeadTools yeast catalog by brand or strain. Returns the exact catalog yeast identity plus authoritative nitrogen requirement, alcohol tolerance, and temperature range. Use it before asking a user to supply a catalog yeast's nutrient requirement.",
  inputSchema: yeastSearchInputSchema
};

export const additiveSearchAgentTool = {
  name: "search_additives" as const,
  description:
    "Return the complete MeadTools additive catalog with each additive's canonical unit and standard dosage per US gallon. Use it before drafting with a named catalog additive when the user did not supply both an amount and unit. Select the best semantic match, preserve its canonical unit, and multiply its dosage per gallon by the requested batch volume. Do not invent an additive unit or dose.",
  inputSchema: ingredientCatalogInputSchema
};

export type WikiAgentToolName = "search_wiki" | "fetch_wiki_page";

export type WikiAgentToolExecution =
  | { status: "ok"; result: WikiSearchResult[] | WikiPageContent }
  | { status: "invalid_input"; issues: string[] }
  | { status: "error"; message: string };

export type WikiAgentTool = {
  name: WikiAgentToolName;
  description: string;
  inputSchema: {
    safeParse: (input: unknown) => { success: boolean };
  };
  execute: (input: unknown) => Promise<WikiAgentToolExecution>;
};

export function createWikiAgentTools(
  options: {
    fetcher?: WikiFetcher;
    allowedWikiFetchUrls?: readonly string[];
  } = {}
): readonly WikiAgentTool[] {
  return [
    {
      name: "search_wiki",
      description:
        "Search the reviewed MeadTools wiki catalog for process, technique, troubleshooting, or ingredient guidance. Fetch a selected page before making a factual process claim.",
      inputSchema: wikiSearchInputSchema,
      async execute(input) {
        const parsed = wikiSearchInputSchema.safeParse(input);
        if (!parsed.success) return invalidInput(parsed.error.issues);

        return {
          status: "ok",
          result: searchWikiIndex(parsed.data.query, {
            limit: parsed.data.limit
          })
        };
      }
    },
    {
      name: "fetch_wiki_page",
      description:
        "Fetch one approved page of the MeadTools wiki (https://wiki.meadtools.com) selected from search results. Cite the returned canonical URL when using the page for brewing guidance.",
      inputSchema: wikiFetchInputSchema,
      async execute(input) {
        const parsed = wikiFetchInputSchema.safeParse(input);
        if (!parsed.success) return invalidInput(parsed.error.issues);

        if (options.allowedWikiFetchUrls) {
          let requestedUrl: string;
          try {
            requestedUrl = normalizeWikiUrl(parsed.data.url);
          } catch (error) {
            return {
              status: "invalid_input",
              issues: [
                error instanceof Error
                  ? error.message
                  : "The wiki URL is invalid."
              ]
            };
          }
          const allowedUrls = new Set(
            options.allowedWikiFetchUrls.map((url) => normalizeWikiUrl(url))
          );
          if (!allowedUrls.has(requestedUrl)) {
            return {
              status: "invalid_input",
              issues: [
                "Select a non-recipe page returned by the current wiki search before fetching it."
              ]
            };
          }
        }

        try {
          return {
            status: "ok",
            result: await fetchWikiPage(parsed.data.url, options)
          };
        } catch (error) {
          return {
            status: "error",
            message:
              error instanceof Error ? error.message : "Wiki retrieval failed."
          };
        }
      }
    }
  ];
}

/**
 * Wiki tools are kept separate from recipeAgentTools so existing deterministic
 * recipe consumers do not gain HTTP behavior implicitly. A hosted adapter can
 * opt into this complete surface explicitly.
 */
export const wikiAgentTools = createWikiAgentTools();

export type HostedAgentTool =
  | (typeof bjcpAgentTools)[number]
  | (typeof calculatorTools)[number]
  | RecipeAgentTool
  | GravityTargetAgentTool
  | BrewActionAgentTool
  | WikiAgentTool
  | typeof ingredientSearchAgentTool
  | typeof additiveSearchAgentTool
  | typeof yeastSearchAgentTool
  | typeof recordRecipePlanAgentTool
  | (typeof accountReadAgentTools)[number]
  | (typeof publicReadAgentTools)[number];
export const hostedAgentTools: readonly HostedAgentTool[] = [
  ...calculatorTools.filter((tool) => isHostedCalculatorTool(tool.name)),
  ...bjcpAgentTools,
  ...accountReadAgentTools,
  ...publicReadAgentTools,
  recordRecipePlanAgentTool,
  ...recipeAgentTools,
  gravityTargetAgentTool,
  prepareBrewActionAgentTool,
  ingredientSearchAgentTool,
  additiveSearchAgentTool,
  yeastSearchAgentTool,
  ...wikiAgentTools
];

export type HostedAgentToolDefinition = {
  name:
    | CalculatorToolName
    | BjcpToolName
    | AccountReadName
    | PublicReadName
    | RecipeAgentToolName
    | WikiAgentToolName
    | CatalogAgentToolName
    | typeof gravityTargetToolName
    | typeof prepareBrewActionToolName;
  description: string;
  parameters: Record<string, unknown>;
};

/**
 * JSON Schema definitions are deliberately provider-neutral. Recipe refinement
 * and explanation receive the active draft from the authenticated server
 * request, never from model-controlled tool arguments.
 */
export const hostedAgentToolDefinitions: readonly HostedAgentToolDefinition[] =
  [
    ...hostedCalculatorToolDefinitions,
    ...bjcpToolDefinitions,
    ...accountReadToolDefinitions,
    ...publicReadToolDefinitions,
    {
      name: recordRecipePlanToolName,
      description: descriptionFor(recordRecipePlanToolName),
      parameters: {
        type: "object",
        properties: {
          plan: {
            type: "object",
            description:
              "A partial BuildRecipeDraftInput containing only the specific, data-backed defaults you just proposed.",
            additionalProperties: true
          }
        },
        required: ["plan"],
        additionalProperties: false
      }
    },
    {
      name: "build_recipe_draft",
      description: descriptionFor("build_recipe_draft"),
      parameters: z.toJSONSchema(
        buildRecipeDraftInputSchema.omit({ deferredAdditives: true }).extend({
          // Catalog tolerance is attached by the host, never requested from
          // the model. Legacy undosed additives are not a new-draft option.
          nutrients: buildRecipeDraftInputSchema.shape.nutrients
            .unwrap()
            .omit({ alcoholTolerance: true })
            .optional()
        }),
        { target: "draft-7", io: "input" }
      )
    },
    {
      name: "explain_recipe",
      description: descriptionFor("explain_recipe"),
      parameters: {
        type: "object",
        properties: {
          topic: {
            type: "string",
            enum: ["abv", "gravity", "volume", "nutrients", "stabilizers"]
          }
        },
        additionalProperties: false
      }
    },
    {
      name: gravityTargetToolName,
      description: descriptionFor(gravityTargetToolName),
      parameters: {
        type: "object",
        properties: {
          targetAbv: { type: "number", minimum: 0, maximum: 30 },
          fermentationFinalGravity: {
            type: "number",
            minimum: 0.97,
            maximum: 1.2
          },
          additionalOgPoints: { type: "number", minimum: 0, maximum: 100 }
        },
        required: ["targetAbv"],
        additionalProperties: false
      }
    },
    {
      name: prepareBrewActionToolName,
      description: descriptionFor(prepareBrewActionToolName),
      parameters: {
        type: "object",
        properties: {
          type: {
            type: "string",
            enum: [
              "NOTE",
              "TASTING",
              "ISSUE",
              "ADDITION",
              "GRAVITY",
              "TEMPERATURE",
              "PH",
              "VOLUME",
              "STAGE_CHANGE"
            ],
            description: "Required uppercase action type."
          },
          title: { type: "string", minLength: 1, maxLength: 160 },
          note: { type: "string", minLength: 1, maxLength: 2000 },
          datetime: { type: "string", format: "date-time" },
          data: {
            type: "object",
            description:
              "Use for additions ({kind, name, amount?, unit?}), pH ({ph}), or volume ({liters, displayValue?, displayUnit?, startingLiters?}).",
            additionalProperties: true
          },
          gravity: { type: "number", minimum: 0.9, maximum: 1.3 },
          temperature: { type: "number", minimum: -50, maximum: 150 },
          temp_units: { type: "string", enum: ["C", "F"] },
          stage_to: { type: "string", enum: [...brewActionStages] }
        },
        required: ["type"],
        additionalProperties: false
      }
    },
    {
      name: "search_ingredients",
      description: descriptionFor("search_ingredients"),
      parameters: {
        type: "object",
        properties: {edition: {type: "string", enum: ["2026"]}, query: {type: "string", maxLength: 160}, limit: {type: "integer", minimum: 1, maximum: 20}},
        additionalProperties: false
      }
    },
    {
      name: "search_additives",
      description: descriptionFor("search_additives"),
      parameters: {
        type: "object",
        properties: {},
        additionalProperties: false
      }
    },
    {
      name: "search_yeasts",
      description: descriptionFor("search_yeasts"),
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", minLength: 2, maxLength: 160 },
          limit: { type: "integer", minimum: 1, maximum: 10 }
        },
        required: ["query"],
        additionalProperties: false
      }
    },
    {
      name: "search_wiki",
      description: descriptionFor("search_wiki"),
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", minLength: 2, maxLength: 500 },
          limit: { type: "integer", minimum: 1, maximum: 10 }
        },
        required: ["query"],
        additionalProperties: false
      }
    },
    {
      name: "fetch_wiki_page",
      description: descriptionFor("fetch_wiki_page"),
      parameters: {
        type: "object",
        properties: { url: { type: "string", minLength: 1, maxLength: 2_000 } },
        required: ["url"],
        additionalProperties: false
      }
    }
  ];

/** Reviewed remote MCP allowlist; private reads require an authenticated adapter. */
export const mcpAgentToolNames = [
  ...bjcpToolNames,
  ...calculatorToolNames,
  ...mcpAccountReadToolNames,
  ...publicReadToolNames,
  "search_ingredients",
  "search_additives",
  "search_yeasts",
  "search_wiki",
  "fetch_wiki_page",
  "calculate_gravity_target",
  "build_recipe_draft"
] as const;

export type McpAgentToolName = (typeof mcpAgentToolNames)[number];

/** Human-readable discovery metadata shared by remote MCP adapters. */
const mcpToolTitles = {
  classify_bjcp_mead: "Classify a BJCP mead",
  lookup_bjcp_styles: "Look up BJCP styles",
  calculate_juice_sugar: "Calculate juice sugar",
  calculate_ingredient_volumes: "Calculate ingredient volumes",
  evaluate_recipe: "Evaluate a fixed recipe",
  calculate_abv: "Calculate ABV",
  convert_brix_gravity: "Convert Brix and specific gravity",
  estimate_original_gravity: "Estimate original gravity",
  calculate_sulfite: "Calculate sulfite addition",
  calculate_sorbate: "Calculate sorbate addition",
  correct_refractometer: "Correct refractometer reading",
  correct_hydrometer_temperature: "Correct hydrometer temperature",
  calculate_blend: "Calculate a blend",
  calculate_priming_sugar: "Calculate priming sugar",
  calculate_bottling: "Calculate bottling volumes",
  calculate_bench_trial: "Calculate a bench trial",
  search_public_recipes: "Search public recipes",
  get_public_recipe: "Get a public recipe",
  search_public_brews: "Search public brews",
  get_public_brew: "Get a public brew",
  summarize_public_brews: "Summarize public brews",
  list_brews: "List my brews",
  get_brew: "Get my brew",
  get_brew_timeline: "Get my brew timeline",
  get_brew_sensor_history: "Get my brew sensor history",
  summarize_brew_sensor_history: "Summarize my brew sensor history",
  list_recipes: "List my recipes",
  get_recipe: "Get my recipe",
  search_ingredients: "Search ingredients",
  search_additives: "Search additives",
  search_yeasts: "Search yeasts",
  search_wiki: "Search the MeadTools wiki",
  fetch_wiki_page: "Read a MeadTools wiki page",
  calculate_gravity_target: "Calculate a gravity target",
  build_recipe_draft: "Build an unsaved recipe draft"
} satisfies Record<McpAgentToolName, string>;

const mcpSourceToolDefinitions = [
  ...calculatorToolDefinitions,
  ...publicReadToolDefinitions,
  ...hostedAgentToolDefinitions.filter(
    (
      definition
    ): definition is HostedAgentToolDefinition & {
      name: Extract<McpAgentToolName, HostedAgentToolDefinition["name"]>;
    } =>
      !isCalculatorTool(definition.name) &&
      !isPublicReadTool(definition.name) &&
      mcpAgentToolNames.some((name) => name === definition.name)
  )
];

/**
 * Shared descriptions each MCP description was written from. A test pins
 * their hashes so a change here forces review of `mcpToolDescriptions`.
 */
export const mcpToolSourceDescriptions = Object.fromEntries(
  mcpSourceToolDefinitions.map((tool) => [tool.name, tool.description])
) as Record<McpAgentToolName, string>;

/** MCP definitions: shared schemas and execution, MCP-specific prose. */
export const mcpAgentToolDefinitions = mcpSourceToolDefinitions.map(
  (tool) => ({
    ...tool,
    title: mcpToolTitles[tool.name],
    description: mcpToolDescriptions[tool.name]
  })
);

/** Keep MCP execution on the same validated domain path as hosted chat. */
export async function executeMcpAgentTool(
  toolName: string,
  input: unknown,
  options: Pick<
    NonNullable<Parameters<typeof executeHostedAgentTool>[2]>,
    "fetcher" | "ingredientLookup" | "additiveLookup" | "yeastLookup"
  > & {
    accountReadAdapter?: AccountReadAdapter;
    publicReadAdapter?: PublicReadAdapter;
    bjcpCatalogLookup?: BjcpCatalogLookup;
  } = {}
): Promise<HostedAgentToolExecution> {
  if (!mcpAgentToolNames.some((name) => name === toolName)) {
    return { status: "unknown_tool", toolName };
  }
  if (isCalculatorTool(toolName)) return executeCalculatorTool(toolName, input);
  return executeHostedAgentTool(toolName, input, options);
}

export type HostedAgentToolExecution =
  | BjcpToolExecution
  | ReturnType<typeof executeCalculatorTool>
  | RecipeAgentToolExecution
  | RecordRecipePlanAgentToolExecution
  | ReturnType<typeof executeGravityTargetAgentTool>
  | BrewActionAgentToolExecution
  | CatalogAgentToolExecution
  | WikiAgentToolExecution
  | Awaited<ReturnType<typeof executeAccountReadTool>>
  | Awaited<ReturnType<typeof executePublicReadTool>>;

export async function executeHostedAgentTool(
  toolName: string,
  input: unknown,
  options: {
    fetcher?: WikiFetcher;
    allowedWikiFetchUrls?: readonly string[];
    ingredientLookup?: IngredientLookup;
    additiveLookup?: AdditiveLookup;
    yeastLookup?: YeastLookup;
    brewActionTarget?: BrewActionTarget;
    accountReadAdapter?: AccountReadAdapter;
    publicReadAdapter?: PublicReadAdapter;
    bjcpCatalogLookup?: BjcpCatalogLookup;
  } = {}
): Promise<HostedAgentToolExecution> {
  if (isBjcpTool(toolName) || (toolName === "search_ingredients" && typeof input === "object" && input !== null && "edition" in input)) return executeBjcpTool(toolName, input, options.bjcpCatalogLookup);
  if (isHostedCalculatorTool(toolName)) return executeCalculatorTool(toolName, input);
  if (isPublicReadTool(toolName)) {
    return executePublicReadTool(toolName, input, options.publicReadAdapter);
  }
  if (isMcpAccountReadTool(toolName)) {
    return executeAccountReadTool(
      toolName as AccountReadName,
      input,
      options.accountReadAdapter
    );
  }
  if (toolName === recordRecipePlanToolName) {
    return executeRecordRecipePlanAgentTool(input);
  }
  if (recipeAgentTools.some((tool) => tool.name === toolName)) {
    return executeRecipeAgentTool(toolName, input);
  }
  if (toolName === gravityTargetToolName) {
    return executeGravityTargetAgentTool(input);
  }
  if (toolName === prepareBrewActionToolName) {
    return executePrepareBrewActionTool(input, options.brewActionTarget);
  }
  if (toolName === ingredientSearchAgentTool.name) {
    const parsed = ingredientCatalogInputSchema.safeParse(input);
    if (!parsed.success) return invalidInput(parsed.error.issues);
    if (!options.ingredientLookup) {
      return {
        status: "error",
        message: "Ingredient lookup is not configured for this chat."
      };
    }
    try {
      return {
        status: "ok",
        result: await options.ingredientLookup()
      };
    } catch (error) {
      return {
        status: "error",
        message:
          error instanceof Error ? error.message : "Ingredient lookup failed."
      };
    }
  }
  if (toolName === yeastSearchAgentTool.name) {
    const parsed = yeastSearchInputSchema.safeParse(input);
    if (!parsed.success) return invalidInput(parsed.error.issues);
    if (!options.yeastLookup) {
      return {
        status: "error",
        message: "Yeast lookup is not configured for this chat."
      };
    }
    try {
      return {
        status: "ok",
        result: await options.yeastLookup(
          parsed.data.query,
          parsed.data.limit ?? 5
        )
      };
    } catch (error) {
      return {
        status: "error",
        message: error instanceof Error ? error.message : "Yeast lookup failed."
      };
    }
  }
  if (toolName === additiveSearchAgentTool.name) {
    const parsed = ingredientCatalogInputSchema.safeParse(input);
    if (!parsed.success) return invalidInput(parsed.error.issues);
    if (!options.additiveLookup) {
      return {
        status: "error",
        message: "Additive lookup is not configured for this chat."
      };
    }
    try {
      return { status: "ok", result: await options.additiveLookup() };
    } catch (error) {
      return {
        status: "error",
        message:
          error instanceof Error ? error.message : "Additive lookup failed."
      };
    }
  }

  const tool = createWikiAgentTools(options).find(
    (candidate) => candidate.name === toolName
  );
  if (!tool) return { status: "unknown_tool", toolName };

  return tool.execute(input);
}

function invalidInput(
  issues: Array<{ path: Array<PropertyKey>; message: string }>
): { status: "invalid_input"; issues: string[] } {
  return {
    status: "invalid_input",
    issues: issues.map((issue) =>
      issue.path.length > 0
        ? `${issue.path.map(String).join(".")}: ${issue.message}`
        : issue.message
    )
  };
}

function descriptionFor(
  toolName:
    | AccountReadName
    | RecipeAgentToolName
    | WikiAgentToolName
    | CatalogAgentToolName
    | typeof gravityTargetToolName
    | typeof prepareBrewActionToolName
): string {
  const tool = hostedAgentTools.find(
    (candidate) => candidate.name === toolName
  );
  if (!tool)
    throw new Error(`Missing hosted agent tool definition for ${toolName}.`);
  return tool.description;
}

export * from "./mcp-permissions";

export * from "./account-reads";

export * from "./mcp-guidance";

export {
  mcpToolDescriptions,
  mcpToolDescriptionSourceHashes
} from "./mcp-descriptions";

export { isExplicitlyUnrelatedBrewingRequest } from "./brewing-scope";

export * from "./reading-evidence";

export { photoReaderInstructions, photoReaderRequest } from "./photo-reader";
