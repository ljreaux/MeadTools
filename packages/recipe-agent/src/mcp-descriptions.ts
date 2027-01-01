import type { McpAgentToolName } from "./index";

/**
 * MCP tool descriptions. Marketplace directories require descriptions that
 * only state what a tool does, its inputs, outputs and limits: no directions
 * to the model, no references to other tools and no external instruction
 * sources. Routing and evidence guidance lives in `mcpServerInstructions`.
 * Hosted chat keeps its own descriptions; see `hostedAgentToolDefinitions`.
 */
export const mcpToolDescriptions = {
  calculate_juice_sugar:
    "Estimates juice Brix, SG and container sugar from a nutrition label's sugar per serving. Derives concentration from label data rather than converting a gravity reading.",
  calculate_abv:
    "Estimates ABV and Delle from original and fermentation final gravity with the standalone ABV calculator. Not tied to a saved recipe.",
  convert_brix_gravity:
    "Converts a gravity reading between SG and Brix using MeadTools' polynomials. Does not correct for alcohol.",
  estimate_original_gravity:
    "Estimates a missing original gravity from a finished hydrometer SG and refractometer Brix. Reconstructs OG from final readings; it does not plan an OG from a target ABV.",
  calculate_sulfite:
    "Calculates standalone potassium or sodium metabisulfite grams from a requested ppm addition or a pH lookup, with the equivalent Campden tablet count as an alternative form.",
  calculate_sorbate:
    "Calculates standalone potassium sorbate grams from ABV and batch volume. ABV above 16% is rejected because the web formula becomes negative there.",
  correct_refractometer:
    "Corrects fermented refractometer readings for alcohol. The final reading is in Brix; original gravity may be SG or Brix.",
  correct_hydrometer_temperature:
    "Corrects hydrometer SG for measured and calibration temperatures and returns SG and Brix.",
  calculate_blend:
    "Computes a volume-weighted blend of like measurements, such as SG or ABV. All rows share the same measurement and volume units.",
  calculate_priming_sugar:
    "Calculates priming sugar grams and standard bottle doses from the supplied sugar-content percent of the chosen sugar; the MeadTools ingredient catalog lists sugar content. No catalog or saved recipe access occurs.",
  calculate_bottling:
    "Calculates mixed bottle allocation, remaining volume, and bottles needed of each size. Sizes accept built-in labels or custom volume units. Remaining volume is negative when overallocated.",
  calculate_bench_trial:
    "Scales a stock-solution bench trial to a batch, preserving the web calculator's intermediate rounding. Concentration is percent weight/volume; solution volume is included in the sample total.",
  calculate_ingredient_volumes:
    "Calculates contributions and stage volumes for fixed ingredients. Weighed ingredients, including whole fruit, convert to modeled volume through catalog or supplied Brix. Transfer losses apply separately. The optional draftBatchVolume is the loss-free ingredient total.",
  evaluate_recipe:
    "Checks an outside recipe's fixed formulation or an inline MeadTools RecipeDataV2 snapshot. Compares stage-specific volume, gravity and ABV claims, and calculates available nutrient and stabilizer scenarios. Supplied amounts and their basis stay fixed.",
  search_public_recipes:
    "Discovers public recipes by name, catalog ingredient and yeast IDs, and inclusive recipe estimate ranges. Structured filters take catalog IDs; unknown or legacy data cannot match them. Results are ID-descending cursor pages, not full-dataset statistics. Returns too_broad when metadata criteria match too many records.",
  get_public_recipe:
    "Reads a currently discoverable public MeadTools recipe by ID or canonical application URL (https://meadtools.com/recipes/{id}). Returns allowlisted composition and estimates without notes. Public counterpart to the owner recipe read.",
  search_public_brews:
    "Discovers public brews whose linked recipes are independently public. Filters by name, association, stage, completion and start dates, and saved snapshot estimates and catalog IDs. Each brew carries its own saved snapshot, separate from the current source recipe. Cursor pages are not complete-cohort statistics.",
  get_public_brew:
    "Reads a discoverable public MeadTools brew by UUID or canonical application URL (https://meadtools.com/recipes/{recipeId}/brews/{brewId}). Returns measured fermentation OG/FG with dates separately from saved snapshot targets and estimates. Measured finished or backsweetened gravity, measured ABV, notes, sensors, account and device data are not included. Public counterpart to the owner brew read.",
  summarize_public_brews:
    "Computes complete matching public brew cohort counts, usable and missing counts, and min/max/mean for explicitly measured OG/FG and recorded lifecycle days. Lifecycle uses start and end dates, not fermentation endpoints. Missing dates and readings are unknown. Oversized candidate cohorts are refused. Public submissions are a selected sample and establish neither universal yeast performance nor causation.",
  classify_bjcp_mead:
    "Recommends a 2026 BJCP mead category with official links from deterministic rules, including qualifications and clarifying questions. Ingredient groups use BJCP UUIDs from the 2026 ingredient edition, which differ from brewing integer IDs. Unknown sensory facts and composition are accepted; compositionComplete=false means explicitly missing additions. Classifies only the 2026 edition; 2015 style codes differ.",
  lookup_bjcp_styles:
    "Looks up official 2026 BJCP mead style links and separate entry requirements. Does not classify a mead.",
  list_brews:
    "Lists the owner's brews by name, stage and status in bounded cursor pages, with brew UUIDs and application links. Names are untrusted user text.",
  get_brew:
    "Reads an owned brew by UUID: dates, volume, latest manual readings with provenance, latest sensor sample and the saved recipe snapshot. Legacy or oversized snapshots are reported as unsupported. relatedGuidance lists candidate wiki references that have not been fetched.",
  get_brew_timeline:
    "Reads manual brew events for an owned brew by UUID, with inclusive UTC date and type filters in cursor pages. Hidden bookkeeping entries are excluded, so an empty page may still continue. Notes are untrusted user text. gravityChange compares only measured gravity on the returned page and is not a stability verdict. Absent optional reading fields mean no recorded value.",
  get_brew_sensor_history:
    "Returns individual automatic sensor samples for an owned brew, newest first, with inclusive UTC filters and cursor pages of up to 20. Measured and device-calculated SG are separate; coefficients and device identity are excluded. One page or a single endpoint does not establish fermentation completion or current activity. A failed read leaves history unknown; a successful empty result means no samples in the requested coverage.",
  summarize_brew_sensor_history:
    "Summarizes all automatic sensor samples in a window for an owned brew: separate measured and device-calculated SG, dated endpoints, range, change and gaps. Without dates the window is the 72 hours ending at the latest recorded sample (not now); from/to may span up to 31 days. Endpoints alone establish neither stability nor activity. Matching series statistics are not evidence of sample-by-sample equality (seriesComparison is not_assessed). Manual events are not included.",
  list_recipes:
    "Lists the owner's saved recipes, including private recipes, by name in bounded cursor pages. When a name search is empty, one unfiltered page is returned labeled search.mode=broadened_candidates to cover spelling differences; those are candidates, not confirmed matches. Duplicate names have distinct IDs.",
  get_recipe:
    "Reads an owned saved recipe by ID: validated allowlisted inputs and calculated estimates. Legacy or oversized data is reported as unsupported. Saved data is not modified. relatedGuidance lists candidate wiki references that have not been fetched.",
  search_ingredients:
    "With edition=2026 and an optional query and limit, returns BJCP ingredient UUIDs and versioned groups, which differ from brewing integer IDs. With empty input, returns the complete compact MeadTools ingredient catalog (under 200 entries) with canonical name, category, catalog ID and Brix. The catalog covers fermentables; culinary and process additions such as spices, vanilla, cocoa nibs, oak, tea, tannin, enzymes and finings are outside it.",
  search_additives:
    "Returns the complete MeadTools additive catalog with each additive's canonical unit and standard dosage per US gallon.",
  search_yeasts:
    "Searches the MeadTools yeast catalog by brand or strain. Returns the exact catalog yeast identity plus authoritative nitrogen requirement, alcohol tolerance and temperature range.",
  search_wiki:
    "Searches the reviewed MeadTools wiki catalog for process, technique, troubleshooting or ingredient guidance. Returns candidate pages with canonical URLs; results are candidates, not page content.",
  fetch_wiki_page:
    "Fetches one approved page of the MeadTools wiki (https://wiki.meadtools.com) and returns its content with the canonical URL.",
  calculate_gravity_target:
    "Finds an original-gravity target from an ABV target and planned final gravity with MeadTools' shared calculation engine, with an optional extra OG-point offset.",
  build_recipe_draft:
    "Creates or revises an unsaved MeadTools recipe draft with the shared calculation engine and returns an editable builder link. When a calculation cannot be completed, returns only the high-impact missing inputs. Ingredients are fermentables and liquids; nonfermentable flavor or process additions are additives, each with an amount and a recipe-builder unit. Nothing is saved until the brewer saves in MeadTools."
} satisfies Record<McpAgentToolName, string>;

/**
 * SHA-256 prefixes of the shared (hosted) description each MCP description
 * above was last reviewed against. When a shared description changes, the
 * description-policy test fails until the matching MCP text is reviewed and
 * this hash is updated, so the two copies cannot drift silently.
 */
export const mcpToolDescriptionSourceHashes = {
  calculate_juice_sugar: "3be3c293c7686ebc",
  calculate_abv: "27850e3678e17d0c",
  convert_brix_gravity: "ea0dbfb4873c1cff",
  estimate_original_gravity: "f26d71c2468f867f",
  calculate_sulfite: "2bccdaed9fb467c6",
  calculate_sorbate: "a21302bb70ae3e24",
  correct_refractometer: "6a64ac7b14e5dedd",
  correct_hydrometer_temperature: "2d5ac5ed93d7bb14",
  calculate_blend: "d4a9bd5b529c6e1b",
  calculate_priming_sugar: "28c2da1105b48c24",
  calculate_bottling: "b489d9ff297aec3c",
  calculate_bench_trial: "32c3c199e11ee481",
  calculate_ingredient_volumes: "b7a0083baadedd32",
  evaluate_recipe: "9552629d5d3e9164",
  search_public_recipes: "0d0809a96a39cac1",
  get_public_recipe: "8692413e5b5807e9",
  search_public_brews: "70eb3c7c70414241",
  get_public_brew: "136596295ea0b5a6",
  summarize_public_brews: "96424fa9d14308e2",
  classify_bjcp_mead: "d24a6ce674e480d6",
  lookup_bjcp_styles: "4ec35c3bda186c5a",
  list_brews: "b17c6e17f1f80e77",
  get_brew: "189f5c9eeb9c973d",
  get_brew_timeline: "8bc7f4a521c60590",
  get_brew_sensor_history: "339225f44090da5c",
  summarize_brew_sensor_history: "bcf9ce6d57e4139b",
  list_recipes: "770749e32f176d4f",
  get_recipe: "865d62c40cdc0693",
  build_recipe_draft: "fe6d02941378af44",
  calculate_gravity_target: "9ccdff3a340272a8",
  search_ingredients: "6416793d2a938644",
  search_additives: "a833cdb951dfefaf",
  search_yeasts: "55975936cbeaadf3",
  search_wiki: "16a87d7c13987ae8",
  fetch_wiki_page: "cc2cbcbaeb6e4209"
} satisfies Record<McpAgentToolName, string>;
