import assert from "node:assert/strict";
import test from "node:test";

import { brewResponseSchema } from "@meadtools/api-contract/brews";
import type { PublicBrewDetailResponse } from "@meadtools/api-contract/contracts";
import { calcABV } from "@meadtools/core/gravity";
import { buildRecipeDraft } from "@meadtools/recipe-workflows";

import {
  publicBrewAsBrewResponse,
  publicBrewName,
  publicBrewRecipeSummary,
  wirelessTemperatureUnit
} from "../src/recipes/public-brews";

function recipeData() {
  const result = buildRecipeDraft({
    batchVolume: { value: 5, unit: "gal" },
    targetAbv: 12,
    fermentationFinalGravity: 1.005,
    ingredients: [{ name: "Honey", role: "adjustable_fermentable" }],
    allowWaterFill: true,
    nutrients: {
      enabled: true,
      yeastBrand: "Lalvin",
      yeastStrain: "71B",
      nitrogenRequirement: "Medium",
      schedule: "tosna",
      numberOfAdditions: 4,
      goFermType: "Go-Ferm"
    },
    stabilizers: { enabled: false }
  });
  if (result.status !== "recipe") throw new Error("Invalid fixture");
  return result.recipeData;
}

const entry = (id: string, datetime: string, gravity: number, readingRole: string) => ({
  id, datetime, type: "GRAVITY" as const, title: null, note: null, gravity,
  temperature: null, temp_units: null, data: { readingRole }
});

function publicBrew(overrides: Partial<PublicBrewDetailResponse> = {}): PublicBrewDetailResponse {
  const entries = [
    entry("e1", "2026-01-02T00:00:00.000Z", 1.1, "OG"),
    entry("e2", "2026-02-02T00:00:00.000Z", 1.004, "FG")
  ];
  return {
    id: "44444444-4444-4444-8444-444444444444",
    name: "  ",
    start_date: "2026-01-02T00:00:00.000Z",
    end_date: null,
    stage: "SECONDARY",
    batch_number: 2,
    current_volume_liters: 18.9,
    gravity_unit_preference: "SG",
    public: true,
    recipe_id: 42,
    recipe_name: "Shared Traditional",
    entry_count: 2,
    latest_gravity: 1.004,
    cover_image_id: null,
    owner: { displayName: "brewer" },
    recipe_snapshot: { id: 42, name: "Shared Traditional", version: 2, dataV2: recipeData() },
    entries,
    entries_by_stage: [{ stage: "PRIMARY", entries: [entries[0]!] }, { stage: "SECONDARY", entries: [entries[1]!] }],
    logs: [],
    ...overrides
  };
}

test("a shared brew without a name uses its recipe's, then a placeholder", () => {
  assert.equal(publicBrewName({ name: " Batch A ", recipe_name: "Traditional" }, "Untitled brew"), "Batch A");
  assert.equal(publicBrewName({ name: "  ", recipe_name: "Traditional" }, "Untitled brew"), "Traditional");
  assert.equal(publicBrewName({ name: null, recipe_name: null }, "Untitled brew"), "Untitled brew");
});

test("a public brew reads as a brew the Mobile timeline and charts accept", () => {
  const brew = publicBrew();
  const adapted = publicBrewAsBrewResponse(brew);
  assert.equal(brewResponseSchema.safeParse(adapted).success, true);
  assert.equal(adapted.requested_email_alerts, false);
  assert.deepEqual(adapted.entries.map((item) => item.user_id), [null, null]);
  assert.deepEqual(adapted.entries_by_stage.map((bucket) => bucket.stage), ["PRIMARY", "SECONDARY"]);
  assert.equal("owner" in adapted, false, "the brewer's name stays on the public page only");
});

test("the recipe summary matches the web: estimates, measured OG and FG, ABV and volume", () => {
  const summary = publicBrewRecipeSummary(publicBrew());
  assert.equal(summary.og, 1.1);
  assert.equal(summary.fg, 1.004);
  assert.equal(summary.abv, calcABV(1.1, 1.004));
  assert.equal(summary.estimatedFg, 1.005);
  assert.ok(summary.estimatedOg !== null && summary.estimatedOg > 1.08);
  assert.ok(summary.volumeLiters !== null && summary.volumeLiters > 18);
  assert.equal(summary.volumeUnit, "gal");

  // Without a recipe snapshot or readings there is nothing to estimate.
  const bare = publicBrewRecipeSummary(publicBrew({ recipe_snapshot: null, entries: [], entries_by_stage: [], latest_gravity: null }));
  assert.deepEqual(
    [bare.estimatedOg, bare.estimatedFg, bare.og, bare.fg, bare.abv, bare.volumeLiters],
    [null, null, null, null, null, null]
  );
});

test("wireless readings use their first stated temperature unit, else °F", () => {
  assert.equal(wirelessTemperatureUnit([{ temp_units: "C" }, { temp_units: "F" }]), "C");
  assert.equal(wirelessTemperatureUnit([]), "F");
});
