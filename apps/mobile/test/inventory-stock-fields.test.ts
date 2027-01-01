import assert from "node:assert/strict";
import test from "node:test";

import {
  amountError,
  ingredientStockCategory,
  linkFitsCategory,
  stockFieldErrors,
  stockUnits,
  suggestedStockUnit
} from "../src/inventory/stock-fields";
import {
  buildStockCommand,
  type StockDraft
} from "../src/inventory/stock-draft";

const draft: StockDraft = {
  name: "Honey",
  category: "honey",
  unit: "kg",
  amount: "2",
  notes: "",
  catalogReference: null
};

test("names the problem with an amount", () => {
  const change = { whole: false, allowZero: false };
  assert.equal(amountError(" ", change), "amount");
  assert.equal(amountError("abc", change), "precision");
  assert.equal(amountError("0", change), "positive");
  assert.equal(amountError("0", { ...change, allowZero: true }), null);
  assert.equal(amountError("1.5", { ...change, whole: true }), "whole");
  assert.equal(amountError("1.0000001", change), "precision");
  assert.equal(amountError("2,5", change), null);
});

test("finds the missing fields for each form", () => {
  assert.deepEqual(
    stockFieldErrors("add", { ...draft, name: " ", amount: "" }),
    { name: true, amount: "amount" }
  );
  assert.deepEqual(stockFieldErrors("details", { ...draft, amount: "" }), {
    name: false,
    amount: null
  });
  assert.deepEqual(
    stockFieldErrors("manual_use", { ...draft, name: "", amount: "0" }),
    { name: false, amount: "positive" }
  );
});

test("a form without field errors builds a command, and one with errors doesn't", () => {
  for (const amount of ["", "0", "2", "2,5", "1.0000001", "abc", "-1"]) {
    const errors = stockFieldErrors("add", { ...draft, amount });
    const command = buildStockCommand(
      "add",
      { ...draft, amount },
      undefined,
      "94d08cb3-c82b-4d65-b290-512dbf72502d"
    );
    assert.equal(errors.amount === null, command !== null, amount);
  }
});

test("offers every unit once, likely ones first", () => {
  assert.deepEqual(stockUnits("packaging", true), ["units"]);
  for (const category of ["honey", "fruit", "yeast", "additive"] as const) {
    for (const metric of [true, false]) {
      const units = stockUnits(category, metric);
      assert.equal(units.length, 18);
      assert.equal(new Set(units).size, 18);
    }
  }
  assert.equal(stockUnits("honey", true)[0], "kg");
  assert.equal(stockUnits("honey", false)[0], "lb");
});

test("suggests the unit the brewer already uses for that kind of stock", () => {
  const stock = [
    {
      name: "Honey",
      category: "honey" as const,
      quantity: { unit: "lb" as const }
    },
    {
      name: "Honey",
      category: "honey" as const,
      quantity: { unit: "lb" as const }
    },
    {
      name: "Honey",
      category: "honey" as const,
      quantity: { unit: "kg" as const }
    }
  ];
  assert.equal(suggestedStockUnit("honey", "Honey", stock, true), "lb");
  assert.equal(suggestedStockUnit("yeast", "D47", stock, true), "g");
});

test("suggests weights for whole fruit and volumes for juice", () => {
  const stock = [
    {
      name: "Lime Juice",
      category: "fruit" as const,
      quantity: { unit: "fl_oz" as const }
    }
  ];
  assert.equal(
    suggestedStockUnit("fruit", "Key Lime Juice", stock, false),
    "fl_oz"
  );
  assert.equal(suggestedStockUnit("fruit", "Blueberry", stock, false), "lb");
  assert.equal(suggestedStockUnit("fruit", "Apple Juice", [], true), "L");
});

test("sorts catalog ingredients into stock categories", () => {
  assert.equal(ingredientStockCategory("Honey", "sugar"), "honey");
  assert.equal(ingredientStockCategory("Honeyberry", "fruit"), "fruit");
  assert.equal(ingredientStockCategory("Orange Juice", "juice"), "fruit");
  assert.equal(ingredientStockCategory("Brown Sugar", "sugar"), "additive");
});

test("keeps a catalog link only while it fits the category", () => {
  const ingredient = { catalog: "ingredient" as const, id: "1" };
  assert.equal(linkFitsCategory(ingredient, "fruit"), true);
  assert.equal(linkFitsCategory(ingredient, "yeast"), false);
  assert.equal(
    linkFitsCategory({ catalog: "nutrient", id: "dap" }, "additive"),
    true
  );
  assert.equal(linkFitsCategory(ingredient, "packaging"), false);
  assert.equal(linkFitsCategory(null, "packaging"), true);
});
