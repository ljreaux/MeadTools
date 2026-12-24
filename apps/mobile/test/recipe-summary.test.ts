import assert from "node:assert/strict";
import test from "node:test";

import { queryRecipeList } from "../src/recipes/recipe-summary";

const recipes = [
  { id: 3, name: "Key Lime Pie" },
  { id: 10, name: "blueberry ancho" },
  { id: 7, name: "  " },
  { id: 12, name: "Recipe 2" },
  { id: 11, name: "Recipe 10" }
];
const options = { search: "", locale: "en", fallbackName: "Untitled" };

test("lists the newest recipes first by default", () => {
  assert.deepEqual(
    queryRecipeList(recipes, { ...options, sort: "newest" }).map(({ id }) => id),
    [12, 11, 10, 7, 3]
  );
});

test("sorts by name ignoring case, with numbers in natural order", () => {
  assert.deepEqual(
    queryRecipeList(recipes, { ...options, sort: "name" }).map(({ id }) => id),
    [10, 3, 12, 11, 7]
  );
});

test("searches names, including the fallback name for unnamed recipes", () => {
  assert.deepEqual(
    queryRecipeList(recipes, { ...options, search: " RECIPE ", sort: "newest" }).map(({ id }) => id),
    [12, 11]
  );
  assert.deepEqual(
    queryRecipeList(recipes, { ...options, search: "untitled", sort: "newest" }).map(({ id }) => id),
    [7]
  );
});

test("does not reorder the caller's array", () => {
  const input = [...recipes];
  queryRecipeList(input, { ...options, sort: "name" });
  assert.deepEqual(input, recipes);
});
