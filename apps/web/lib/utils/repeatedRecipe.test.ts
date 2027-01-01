import assert from "node:assert/strict";
import test from "node:test";

import { findRepeatedRecipe } from "./repeatedRecipe";

test("a repeated save finds the recipe it already made, whatever the key order", () => {
  const sent = { version: 2, notes: { primary: [] }, fg: "1.000", flags: undefined };
  const saved = { id: 9, dataV2: { fg: "1.000", notes: { primary: [] }, version: 2 } };
  assert.equal(findRepeatedRecipe(sent, [{ id: 8, dataV2: null }, saved]), saved);
});

test("a changed recipe, or one without current data, is a new recipe", () => {
  const saved = [{ id: 9, dataV2: { version: 2, fg: "1.000" } }];
  assert.equal(findRepeatedRecipe({ version: 2, fg: "1.010" }, saved), null);
  assert.equal(findRepeatedRecipe(undefined, [{ id: 1, dataV2: null }]), null);
});
