import type { PublicRecipesPageResponse } from "@meadtools/api-contract/contracts";

export type PublicRecipe = PublicRecipesPageResponse["recipes"][number];

/** Recipes per request; the server allows 1 to 50. */
export const PUBLIC_RECIPES_PAGE_SIZE = 20;

/** Search waits for a short pause in typing, like the web's public list. */
export const PUBLIC_RECIPES_SEARCH_DELAY_MS = 400;

export const RECIPE_SCOPES = ["mine", "public"] as const;
export type RecipeScope = (typeof RECIPE_SCOPES)[number];

/** The next page to request, or `undefined` once the last page has loaded. */
export function nextPublicRecipePage(last: Pick<PublicRecipesPageResponse, "page" | "totalPages">) {
  return last.page < last.totalPages ? last.page + 1 : undefined;
}

/**
 * The loaded pages as one list. Pages are offsets into a newest-first list,
 * so a recipe published while scrolling pushes earlier rows onto the next
 * page; each recipe is kept once, where it first appeared.
 */
export function mergePublicRecipePages(pages: readonly Pick<PublicRecipesPageResponse, "recipes">[]): PublicRecipe[] {
  const seen = new Set<number>();
  const merged: PublicRecipe[] = [];
  for (const page of pages) {
    for (const recipe of page.recipes) {
      if (seen.has(recipe.id)) continue;
      seen.add(recipe.id);
      merged.push(recipe);
    }
  }
  return merged;
}

/** The owner's public username, or `null` to show "Anonymous" like the web. */
export function publicRecipeAuthor(recipe: { public_username: string | null }) {
  const name = recipe.public_username?.trim() ?? "";
  return name || null;
}

/** The search the server receives: trimmed, with an empty search meaning all recipes. */
export function publicRecipeSearch(value: string) {
  return value.trim();
}

/** How full each of the five rating mugs is (0 to 1) for an average rating. */
export function mugFills(average: number) {
  const safe = Math.min(Math.max(Number.isFinite(average) ? average : 0, 0), 5);
  return Array.from({ length: 5 }, (_, index) => Math.min(Math.max(safe - index, 0), 1));
}

/**
 * The share of a mug icon's box to fill for a fill level. The mug is drawn
 * from x = 3 to x = 21 of its 24-unit box, so half full covers half the mug,
 * not half the box.
 */
export function mugFillWidth(fill: number) {
  if (fill <= 0) return 0;
  if (fill >= 1) return 1;
  return (3 + 18 * fill) / 24;
}
