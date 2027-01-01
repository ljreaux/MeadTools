export const RECIPE_SORTS = ["newest", "name"] as const;
export type RecipeSort = (typeof RECIPE_SORTS)[number];

type ListableRecipe = { id: number; name: string };

/**
 * Filters saved recipes by name and orders them. "newest" uses the recipe id,
 * which increases as recipes are created.
 */
export function queryRecipeList<T extends ListableRecipe>(
  recipes: readonly T[],
  {
    search,
    sort,
    locale,
    fallbackName
  }: { search: string; sort: RecipeSort; locale: string; fallbackName: string }
): T[] {
  const displayName = (recipe: T) => recipe.name.trim() || fallbackName;
  const term = search.trim().toLocaleLowerCase(locale);
  const matches = term
    ? recipes.filter((recipe) => displayName(recipe).toLocaleLowerCase(locale).includes(term))
    : [...recipes];

  if (sort === "name") {
    const collator = new Intl.Collator(locale, { numeric: true, sensitivity: "base" });
    return matches.sort((a, b) => collator.compare(displayName(a), displayName(b)) || b.id - a.id);
  }
  return matches.sort((a, b) => b.id - a.id);
}
