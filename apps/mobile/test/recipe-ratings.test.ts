import assert from "node:assert/strict";
import test from "node:test";

import { userRecipeRating, withRecipeRating } from "../src/recipes/recipe-ratings";

const recipe = { id: 42, averageRating: 3, ratings: [{ rating: 2, user_id: 7 }, { rating: 4, user_id: 8 }] };

test("the account's own rating comes from the recipe's ratings", () => {
  assert.equal(userRecipeRating(recipe.ratings, 8), 4);
  assert.equal(userRecipeRating(recipe.ratings, 9), null);
  assert.equal(userRecipeRating(recipe.ratings, undefined), null);
});

test("a first rating adds to the count; a changed rating replaces the old one", () => {
  const first = withRecipeRating(recipe, 9, { recipe_id: 42, averageRating: 3.67, numberOfRatings: 3, userRating: 5 });
  assert.equal(first.averageRating, 3.67);
  assert.equal(first.ratings.length, 3);
  assert.equal(userRecipeRating(first.ratings, 9), 5);

  const changed = withRecipeRating(first, 7, { recipe_id: 42, averageRating: 4.33, numberOfRatings: 3, userRating: 4 });
  assert.equal(changed.ratings.length, 3);
  assert.equal(userRecipeRating(changed.ratings, 7), 4);
  assert.equal(changed.id, 42);
  assert.deepEqual(recipe.ratings, [{ rating: 2, user_id: 7 }, { rating: 4, user_id: 8 }], "the cached read is not changed in place");
});
