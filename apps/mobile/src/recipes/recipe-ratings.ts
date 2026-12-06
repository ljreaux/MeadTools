import type { RateRecipeResponse } from "@meadtools/api-contract/contracts";

type RatingEntry = { rating: number; user_id: number };

/** The account's own rating of a recipe, from the recipe's ratings, or null. */
export function userRecipeRating(ratings: readonly RatingEntry[], userId: number | null | undefined) {
  if (userId == null) return null;
  return ratings.find((entry) => entry.user_id === userId)?.rating ?? null;
}

/**
 * The recipe read after the account rated it: its new average, and the
 * account's rating added or replaced, so the count and the account's
 * rating show at once.
 */
export function withRecipeRating<T extends { ratings: RatingEntry[]; averageRating: number | null }>(
  recipe: T,
  userId: number,
  result: RateRecipeResponse["rating"]
): T {
  const others = recipe.ratings.filter((entry) => entry.user_id !== userId);
  return {
    ...recipe,
    averageRating: result.averageRating,
    ratings: [...others, { rating: result.userRating, user_id: userId }]
  };
}
