import type { BrewResponse } from "@meadtools/api-contract";
import {
  brewChartSamples,
  buildManualBrewChartData,
  manualTemperatureUnit,
  type BrewChartEntry,
  type BrewChartMetric
} from "@meadtools/brew-domain/brew-charts";
import { L_TO_VOLUME, type VolumeUnit } from "@meadtools/core/recipe";

import type { BrewEntryOutboxRecord } from "@/outbox/entry-outbox-record";
import { brewStageState } from "@/outbox/stage-change";

/**
 * The brew's entries for its charts: the server's, plus readings queued on
 * this device that the server does not have yet. Rejected records are left
 * out, as everywhere else.
 */
export function brewChartEntries(brew: BrewResponse, records: readonly BrewEntryOutboxRecord[]): BrewChartEntry[] {
  const serverIds = new Set(brew.entries.map((entry) => entry.id));
  const queued = records
    .filter((record) => record.delivery.status !== "terminal_failure" && !serverIds.has(record.clientEntryId))
    .map(({ request }) => ({
      datetime: request.datetime,
      type: request.type,
      gravity: request.gravity ?? null,
      temperature: request.temperature ?? null,
      temp_units: request.temp_units ?? null,
      data: request.data
    }));
  return [...brew.entries, ...queued];
}

export type BrewChartSeries = {
  metric: BrewChartMetric;
  samples: ReturnType<typeof brewChartSamples>;
  unit: string;
};

/**
 * The same points as the web's manual timeline chart, as chart series in the
 * brew's gravity unit and the recipe's volume unit, plus the OG and FG times.
 */
export function brewChartData(brew: BrewResponse, records: readonly BrewEntryOutboxRecord[]) {
  const entries = brewChartEntries(brew, records);
  const points = buildManualBrewChartData(entries);
  const { recipe } = brewStageState(brew, records);
  const volumeUnit = (recipe.recipeData?.unitDefaults.volume ?? recipe.derived?.volume.unit ?? "L") as VolumeUnit;
  const gravityUnit = brew.gravity_unit_preference === "BRIX" ? "BRIX" : "SG";
  const temperatureUnit = manualTemperatureUnit(entries);
  const metrics: BrewChartMetric[] = ["gravity", "temperature", "abv", "ph", "volume"];
  return {
    points,
    gravityUnit,
    temperatureUnit,
    volumeUnit,
    series: metrics.map((metric): BrewChartSeries => ({
      metric,
      samples: brewChartSamples(points, metric, { gravityUnit, litersToUnit: L_TO_VOLUME[volumeUnit] }),
      unit:
        metric === "gravity"
          ? gravityUnit === "BRIX" ? "°Bx" : "SG"
          : metric === "temperature"
            ? `°${temperatureUnit}`
            : metric === "abv"
              ? "%"
              : metric === "volume"
                ? volumeUnit
                : ""
    })),
    markers: [
      recipe.actual.originalGravity?.datetime ? { kind: "og" as const, date: recipe.actual.originalGravity.datetime } : null,
      recipe.actual.finalGravity?.datetime ? { kind: "fg" as const, date: recipe.actual.finalGravity.datetime } : null
    ].filter((marker) => marker !== null)
  };
}
