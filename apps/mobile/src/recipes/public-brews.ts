import type {
  BrewResponse,
  PublicBrewDetailResponse,
  PublicBrewListItemResponse,
  PublicBrewLogResponse
} from "@meadtools/api-contract/contracts";
import { buildBrewRecipeStageData } from "@meadtools/brew-domain/recipe-stage";
import { calcABV } from "@meadtools/core/gravity";
import type { VolumeUnit } from "@meadtools/core/recipe";

/** A shared brew's name, falling back to its recipe's like the brewer's own brew page. */
export function publicBrewName(
  brew: Pick<PublicBrewListItemResponse, "name" | "recipe_name">,
  untitled: string
) {
  return brew.name?.trim() || brew.recipe_name?.trim() || untitled;
}

/**
 * A public brew in the shape of the brewer's own brew read, so the Mobile
 * timeline and chart code reads it unchanged. Public brews carry no alert
 * settings or entry authors, so those stay empty.
 */
export function publicBrewAsBrewResponse(brew: PublicBrewDetailResponse): BrewResponse {
  const entry = (item: PublicBrewDetailResponse["entries"][number]) => ({ ...item, user_id: null });
  return {
    id: brew.id,
    name: brew.name,
    start_date: brew.start_date,
    end_date: brew.end_date,
    stage: brew.stage,
    batch_number: brew.batch_number,
    current_volume_liters: brew.current_volume_liters,
    requested_email_alerts: false,
    gravity_unit_preference: brew.gravity_unit_preference,
    public: brew.public,
    recipe_id: brew.recipe_id,
    recipe_name: brew.recipe_name,
    recipe_private: false,
    entry_count: brew.entry_count,
    latest_gravity: brew.latest_gravity,
    cover_image_id: brew.cover_image_id,
    recipe_snapshot: brew.recipe_snapshot,
    entries: brew.entries.map(entry),
    entries_by_stage: brew.entries_by_stage.map((bucket) => ({ stage: bucket.stage, entries: bucket.entries.map(entry) }))
  };
}

export type PublicBrewRecipeSummary = {
  estimatedOg: number | null;
  estimatedFg: number | null;
  og: number | null;
  fg: number | null;
  abv: number | null;
  volumeLiters: number | null;
  /** The recipe's volume unit, for this brew's volumes. */
  volumeUnit: VolumeUnit;
};

/**
 * The web public brew page's Recipe summary: the recipe's estimated OG and
 * FG and volume, the brew's measured OG and FG, and its ABV (from OG and FG,
 * otherwise the latest estimate).
 */
export function publicBrewRecipeSummary(brew: PublicBrewDetailResponse): PublicBrewRecipeSummary {
  const recipe = buildBrewRecipeStageData({
    recipeSnapshot: brew.recipe_snapshot,
    currentVolumeLiters: brew.current_volume_liters,
    latestGravity: brew.latest_gravity,
    entries: brew.entries
  });
  const og = recipe.actual.originalGravity?.gravity ?? null;
  const fg = recipe.actual.finalGravity?.gravity ?? null;
  return {
    estimatedOg: recipe.derived?.gravity.ogPrimary ?? null,
    estimatedFg: Number(recipe.recipeData?.fg) || null,
    og,
    fg,
    abv: og && fg ? calcABV(og, fg) : recipe.actual.currentAbv,
    volumeLiters: recipe.derived?.volume.totalL ?? null,
    volumeUnit: (recipe.recipeData?.unitDefaults.volume ?? recipe.derived?.volume.unit ?? "gal") as VolumeUnit
  };
}

/** The wireless readings' temperature unit, as on the web: the first stated unit, else °F. */
export function wirelessTemperatureUnit(logs: readonly Pick<PublicBrewLogResponse, "temp_units">[]) {
  return logs.find((log) => log.temp_units === "C" || log.temp_units === "F" || log.temp_units === "K")?.temp_units ?? "F";
}
