import assert from "node:assert/strict";
import test from "node:test";

import { brewChartSamples, buildManualBrewChartData, manualTemperatureUnit } from "../src/brew-charts";

const at = (day: number) => `2026-11-${String(day).padStart(2, "0")}T12:00:00.000Z`;

test("chart points: one per reading, ABV estimates kept, hidden rows and bad times dropped, oldest first", () => {
  const points = buildManualBrewChartData([
    { datetime: at(5), type: "GRAVITY", gravity: 1.02 },
    { datetime: at(1), type: "GRAVITY", gravity: 1.1, data: { readingRole: "OG" } },
    { datetime: at(1), type: "GRAVITY", gravity: 1.09, data: { source: "nutrient_basis", hidden: true } },
    { datetime: at(2), type: "GRAVITY", gravity: 0, data: { source: "abv_estimate", hidden: true, abvEstimate: { abv: 4.5 } } },
    { datetime: at(3), type: "TEMPERATURE", temperature: 20, temp_units: "C" },
    { datetime: at(4), type: "PH", data: { ph: 3.6 } },
    { datetime: at(6), type: "VOLUME", data: { liters: 18 } },
    { datetime: null, type: "GRAVITY", gravity: 1.05 },
    { datetime: "not a date", type: "GRAVITY", gravity: 1.05 },
    { datetime: at(7), type: "NOTE", data: null }
  ]);
  assert.deepEqual(points, [
    { date: at(1), gravity: 1.1 },
    { date: at(2), abv: 4.5 },
    { date: at(3), temperature: 20 },
    { date: at(4), ph: 3.6 },
    { date: at(5), gravity: 1.02 },
    { date: at(6), volume: 18 }
  ]);
});

test("temperature unit and chart samples", () => {
  assert.equal(manualTemperatureUnit([]), "F");
  assert.equal(manualTemperatureUnit([{ type: "TEMPERATURE", temperature: 20, temp_units: "C" }]), "C");
  assert.equal(manualTemperatureUnit([{ type: "TEMPERATURE", temperature: null, temp_units: "C" }]), "F");

  const points = [{ date: at(1), gravity: 1.1 }, { date: at(2), volume: 10 }, { date: at(3), gravity: 1.0 }];
  assert.deepEqual(brewChartSamples(points, "gravity"), [{ date: at(1), value: 1.1 }, { date: at(3), value: 1.0 }]);
  const brix = brewChartSamples(points, "gravity", { gravityUnit: "BRIX" });
  assert.ok(brix[0].value > 23 && brix[0].value < 25);
  assert.deepEqual(brewChartSamples(points, "volume", { litersToUnit: 0.5 }), [{ date: at(2), value: 5 }]);
  assert.deepEqual(brewChartSamples(points, "ph"), []);
});
