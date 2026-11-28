import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";

import type { BrewResponse } from "@meadtools/api-contract";
import { colorThemes, radii, spacing, typography } from "@meadtools/design-tokens";

import { TimeSeriesChart, type TimeSeries } from "@/charts/time-series-chart";
import { useThemeColors } from "@/hooks/useThemeColors";
import type { BrewEntryOutboxRecord } from "@/outbox/entry-outbox-record";

import { brewChartData } from "./brew-chart-data";

/**
 * The web's manual timeline chart on Mobile: gravity, temperature, ABV
 * estimates, pH and volume from the brew's entries (and readings queued on
 * this device), with OG and FG marked. Wireless hydrometer readings stay in
 * the hydrometer area.
 */
export function BrewCharts({ brew, records }: { brew: BrewResponse; records: readonly BrewEntryOutboxRecord[] }) {
  const { colors } = useThemeColors();
  const styles = createStyles(colors);
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(true);
  const data = useMemo(() => brewChartData(brew, records), [brew, records]);
  const labels = {
    gravity: data.gravityUnit === "BRIX" ? t("BRIX") : t("nuteSgLabel"),
    temperature: t("temperature"),
    abv: t("ABV"),
    ph: t("brews.charts.phLabel", { defaultValue: "pH" }),
    volume: t("volume")
  };
  const palette = {
    gravity: colors.success,
    temperature: colors.error,
    abv: colors.warning,
    ph: colors.accent,
    volume: colors.textMuted
  };
  // Like the web, only the series that have readings are offered; gravity and
  // temperature start visible.
  const series: TimeSeries[] = data.series
    .filter((item) => item.samples.length > 0)
    .map((item) => ({
      key: item.metric,
      label: labels[item.metric],
      unit: item.unit,
      color: palette[item.metric],
      samples: item.samples,
      digits: item.metric === "gravity" ? (data.gravityUnit === "BRIX" ? 2 : 3) : 2,
      initiallyVisible: item.metric === "gravity" || item.metric === "temperature"
    }));
  const markers = data.markers.map((marker) => ({
    date: marker.date,
    label: t(marker.kind === "og" ? "brews.primary.og" : "brews.primary.fg")
  }));

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded(!expanded)}
        style={({ pressed }) => [styles.header, pressed && styles.pressed]}
      >
        <Text accessibilityRole="header" style={styles.heading}>{t("brews.charts.manualTitle")}</Text>
        <Text style={styles.muted}>{expanded ? "▾" : "▸"}</Text>
      </Pressable>
      {expanded ? (
        series.length ? (
          // Remounting when the offered series change keeps the default
          // visibility right after the first reading of a kind is logged.
          <TimeSeriesChart key={series.map((item) => item.key).join(",")} series={series} markers={markers} />
        ) : (
          <Text style={styles.muted}>{t("brews.charts.noManualReadings")}</Text>
        )
      ) : null}
    </View>
  );
}

function createStyles(colors: typeof colorThemes.light) {
  return StyleSheet.create({
    card: {
      borderColor: colors.border,
      borderRadius: radii.lg,
      borderWidth: 1,
      backgroundColor: colors.surface,
      gap: spacing.sm,
      padding: spacing.lg
    },
    header: { alignItems: "center", flexDirection: "row", gap: spacing.md, minHeight: 44 },
    heading: { color: colors.text, flex: 1, fontSize: typography.size.action, fontWeight: typography.weight.bold },
    muted: { color: colors.textMuted, fontSize: typography.size.body },
    pressed: { opacity: 0.6 }
  });
}
