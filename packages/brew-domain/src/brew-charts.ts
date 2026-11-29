import { toBrix } from "@meadtools/core/gravity";

import type { ChartSample } from "./hydrometer";

/**
 * The brew's manual timeline charts, shared by the web brew tracker and
 * Mobile: one point per gravity, temperature, pH and volume reading, plus the
 * server's ABV estimates. Wireless hydrometer readings are charted in the
 * hydrometer area.
 */

export type BrewChartEntry = {
  datetime?: string | null;
  type: string;
  gravity?: number | null;
  temperature?: number | null;
  temp_units?: string | null;
  data?: unknown;
};

export type BrewChartPoint = {
  date: string;
  gravity?: number;
  abv?: number;
  temperature?: number;
  ph?: number;
  /** Liters. */
  volume?: number;
};

export type BrewChartTemperatureUnit = "C" | "F" | "K";

function time(value: string) {
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** The chart points for a brew's entries, oldest first. */
export function buildManualBrewChartData(entries: readonly BrewChartEntry[]): BrewChartPoint[] {
  const points: BrewChartPoint[] = [];

  for (const entry of entries) {
    if (!entry.datetime || !time(entry.datetime)) continue;

    const data = entry.data as {
      hidden?: unknown;
      source?: unknown;
      abvEstimate?: { abv?: unknown };
      ph?: unknown;
      liters?: unknown;
    } | null;

    if (data?.source === "abv_estimate") {
      const abv = finite(data.abvEstimate?.abv) ? data.abvEstimate.abv : entry.gravity;
      if (finite(abv)) points.push({ date: entry.datetime, abv });
      continue;
    }

    if (data?.hidden) continue;

    if (entry.type === "GRAVITY" && finite(entry.gravity)) {
      points.push({ date: entry.datetime, gravity: entry.gravity });
    }
    if (entry.type === "TEMPERATURE" && finite(entry.temperature)) {
      points.push({ date: entry.datetime, temperature: entry.temperature });
    }
    const ph = data?.ph;
    if (entry.type === "PH" && finite(ph)) {
      points.push({ date: entry.datetime, ph });
    }
    const liters = data?.liters;
    if (entry.type === "VOLUME" && finite(liters)) {
      points.push({ date: entry.datetime, volume: liters });
    }
  }

  return points
    .filter(
      (point) =>
        finite(point.gravity) || finite(point.abv) || finite(point.temperature) || finite(point.ph) || finite(point.volume)
    )
    .sort((a, b) => time(a.date) - time(b.date));
}

/** The unit the temperature points are labelled in: the first temperature reading's unit, else °F. */
export function manualTemperatureUnit(entries: readonly BrewChartEntry[]): BrewChartTemperatureUnit {
  const unit = entries.find(
    (entry) =>
      entry.type === "TEMPERATURE" &&
      finite(entry.temperature) &&
      (entry.temp_units === "F" || entry.temp_units === "C" || entry.temp_units === "K")
  )?.temp_units;
  return unit === "F" || unit === "C" || unit === "K" ? unit : "F";
}

export type BrewChartMetric = "gravity" | "temperature" | "abv" | "ph" | "volume";

/**
 * One metric's samples for a time-series chart. Gravity can be shown in °Bx;
 * volume is converted from liters with `litersToUnit`.
 */
export function brewChartSamples(
  points: readonly BrewChartPoint[],
  metric: BrewChartMetric,
  options: { gravityUnit?: "SG" | "BRIX"; litersToUnit?: number } = {}
): ChartSample[] {
  return points.flatMap((point) => {
    const value = point[metric];
    if (!finite(value)) return [];
    const shown =
      metric === "gravity" && options.gravityUnit === "BRIX"
        ? toBrix(value)
        : metric === "volume"
          ? value * (options.litersToUnit ?? 1)
          : value;
    return [{ date: point.date, value: shown }];
  });
}
