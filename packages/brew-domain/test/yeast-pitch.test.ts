import assert from "node:assert/strict";
import test from "node:test";

import {
  hasValidPacketWeight,
  normalizeNitrogenRequirement,
  yeastMatchesPlanned,
  yeastPitchAddition,
  yeastPitchDefaults,
  type PlannedYeastLike,
  type YeastPitch
} from "../src/yeast";

const planned: PlannedYeastLike = {
  brand: "Fermentis",
  strain: "SafAle US-05",
  yeastId: 12,
  nitrogenRequirement: "Medium",
  plannedAmountG: 2.11
};
const catalog = [
  { id: 12, brand: "Fermentis", name: "SafAle US-05", nitrogen_requirement: "Medium" },
  { id: 40, brand: "Lalvin", name: "EC-1118", nitrogen_requirement: "Low" },
  { id: 41, brand: "Lalvin", name: "71B", nitrogen_requirement: "Very Low" }
];

test("defaults start from the recipe's yeast, or an empty manual yeast", () => {
  assert.deepEqual(yeastPitchDefaults(planned, catalog, false), {
    yeastId: 12,
    brand: "Fermentis",
    strain: "SafAle US-05",
    amount: 2.11,
    unit: "g",
    nitrogenRequirement: "Medium"
  });
  // A recipe yeast without a catalog ID is found by brand and name.
  assert.equal(yeastPitchDefaults({ ...planned, yeastId: null }, catalog, false).yeastId, 12);
  assert.deepEqual(yeastPitchDefaults(null, catalog, true), {
    yeastId: null,
    brand: "Other",
    strain: "",
    amount: undefined,
    unit: "g",
    nitrogenRequirement: "Low"
  });
  assert.equal(normalizeNitrogenRequirement("Extreme"), "Low");
  assert.equal(normalizeNitrogenRequirement("High"), "High");
});

const pitch = (overrides: Partial<YeastPitch> = {}): YeastPitch => ({
  planned,
  brand: "Fermentis",
  strain: "SafAle US-05",
  yeastId: 12,
  nitrogenRequirement: "Medium",
  amount: 2.11,
  unit: "g",
  datetime: "2026-11-24T12:00:00.000Z",
  ...overrides
});

test("the recipe's yeast saves as recipe_yeast with the web's metadata", () => {
  assert.deepEqual(yeastPitchAddition(pitch({ note: "  rehydrated  " })), {
    name: "Fermentis SafAle US-05",
    amount: 2.11,
    unit: "g",
    note: "rehydrated",
    datetime: "2026-11-24T12:00:00.000Z",
    kind: "YEAST",
    source: "recipe_yeast",
    meta: {
      packetWeightG: undefined,
      yeastId: 12,
      brand: "Fermentis",
      strain: "SafAle US-05",
      nitrogenRequirement: "Medium",
      plannedName: "Fermentis SafAle US-05",
      plannedAmount: 2.11,
      plannedUnit: "g",
      plannedYeastId: 12,
      plannedBrand: "Fermentis",
      plannedStrain: "SafAle US-05"
    }
  });
});

test("a different or manual yeast saves as manual_yeast", () => {
  const swapped = yeastPitchAddition(pitch({ brand: "Lalvin", strain: "EC-1118", yeastId: 40, nitrogenRequirement: "Low" }));
  assert.equal(swapped?.source, "manual_yeast");
  assert.equal(swapped?.name, "Lalvin EC-1118");
  assert.equal(swapped?.meta.plannedName, "Fermentis SafAle US-05");

  // Logging a different yeast (no recipe yeast passed), with no brand.
  const manual = yeastPitchAddition(pitch({ planned: null, brand: "Other", strain: " House strain ", yeastId: null, amount: undefined }));
  assert.equal(manual?.source, "manual_yeast");
  assert.equal(manual?.name, "House strain");
  assert.equal(manual?.amount, undefined);
  assert.deepEqual(
    [manual?.meta.brand, manual?.meta.strain, manual?.meta.plannedName, manual?.meta.plannedUnit],
    [null, "House strain", "", undefined]
  );
  assert.equal(yeastPitchAddition(pitch({ planned: null, brand: "Other", strain: "  ", yeastId: null })), null);
  // Forced manual keeps the recipe's yeast in the metadata but never matches it.
  const forced = yeastPitchAddition(pitch({ manual: true }));
  assert.deepEqual([forced?.source, forced?.meta.plannedName], ["manual_yeast", "Fermentis SafAle US-05"]);
});

test("matching uses the catalog yeast or the same brand and strain", () => {
  assert.equal(yeastMatchesPlanned(pitch({ yeastId: null })), true);
  assert.equal(yeastMatchesPlanned(pitch({ yeastId: 12, strain: "renamed" })), true);
  assert.equal(yeastMatchesPlanned(pitch({ yeastId: null, strain: "US-05" })), false);
  assert.equal(yeastMatchesPlanned(pitch({ planned: null })), false);
});

test("packets need a weight per packet", () => {
  assert.equal(hasValidPacketWeight({ unit: "g", amount: 5 }), true);
  assert.equal(hasValidPacketWeight({ unit: "units", amount: 2 }), false);
  assert.equal(hasValidPacketWeight({ unit: "units", amount: 2, packetWeightG: 0 }), false);
  assert.equal(hasValidPacketWeight({ unit: "units", amount: 0, packetWeightG: 5 }), false);
  assert.equal(yeastPitchAddition(pitch({ unit: "units", amount: 2 })), null);
  const packets = yeastPitchAddition(pitch({ unit: "units", amount: 2, packetWeightG: 11.5 }));
  assert.deepEqual([packets?.amount, packets?.unit, packets?.meta.packetWeightG], [2, "units", 11.5]);
});
