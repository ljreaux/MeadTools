import assert from "node:assert/strict";
import test from "node:test";

import {
  mergePublicRecipePages,
  mugFills,
  mugFillWidth,
  nextPublicRecipePage,
  publicRecipeAuthor,
  publicRecipeSearch,
  type PublicRecipe
} from "../src/recipes/public-recipes";

function recipe(id: number, public_username = "brewer"): PublicRecipe {
  return {
    id,
    user_id: 1,
    name: `Recipe ${id}`,
    recipeData: "",
    yanFromSource: null,
    yanContribution: "",
    nutrientData: "",
    advanced: false,
    nuteInfo: null,
    primaryNotes: [],
    secondaryNotes: [],
    dataV2: null,
    version: 2,
    private: false,
    lastActivityEmailAt: null,
    activityEmailsEnabled: false,
    users: { public_username, active: true },
    public_username,
    averageRating: 0,
    numberOfRatings: 0
  };
}

test("asks for the next public page until the last one", () => {
  assert.equal(nextPublicRecipePage({ page: 1, totalPages: 3 }), 2);
  assert.equal(nextPublicRecipePage({ page: 3, totalPages: 3 }), undefined);
  // An empty result reports zero pages.
  assert.equal(nextPublicRecipePage({ page: 1, totalPages: 0 }), undefined);
});

test("keeps each public recipe once, where it first appeared", () => {
  // Recipe 5 was pushed onto page 2 by a recipe published between requests.
  const merged = mergePublicRecipePages([
    { recipes: [recipe(9), recipe(7), recipe(5)] },
    { recipes: [recipe(5), recipe(4)] }
  ]);
  assert.deepEqual(merged.map((item) => item.id), [9, 7, 5, 4]);
  assert.deepEqual(mergePublicRecipePages([]), []);
});

test("shows Anonymous for owners without a public username", () => {
  assert.equal(publicRecipeAuthor(recipe(1, "mel")), "mel");
  assert.equal(publicRecipeAuthor(recipe(1, "")), null);
  assert.equal(publicRecipeAuthor(recipe(1, "   ")), null);
});

test("sends a trimmed search", () => {
  assert.equal(publicRecipeSearch("  cyser "), "cyser");
  assert.equal(publicRecipeSearch("   "), "");
});

test("fills rating mugs to the average", () => {
  assert.deepEqual(mugFills(3.5), [1, 1, 1, 0.5, 0]);
  assert.deepEqual(mugFills(0), [0, 0, 0, 0, 0]);
  assert.deepEqual(mugFills(7), [1, 1, 1, 1, 1]);
  assert.deepEqual(mugFills(Number.NaN), [0, 0, 0, 0, 0]);
  assert.equal(mugFillWidth(0), 0);
  assert.equal(mugFillWidth(1), 1);
  assert.equal(mugFillWidth(0.5), 0.5);
  assert.equal(mugFillWidth(0.25), 7.5 / 24);
});
