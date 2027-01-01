import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useTranslation } from "react-i18next";

import { typography } from "@meadtools/design-tokens";

import { useThemeColors } from "@/hooks/useThemeColors";
import { mugFillWidth, mugFills } from "@/recipes/public-recipes";
import { numberFormat } from "@/number-format";

// The web's rating mug (Lucide "beer", ISC license), drawn on a 24-unit grid.
const MUG_PATHS = [
  "M17 11h1a3 3 0 0 1 0 6h-1",
  "M9 12v6",
  "M13 12v6",
  "M14 7.5c-1 0-1.44.5-3 .5s-2-.5-3-.5-1.72.5-2.5.5a2.5 2.5 0 0 1 0-5c.78 0 1.57.5 2.5.5S9.44 2 11 2s2 1.5 3 1.5 1.72-.5 2.5-.5a2.5 2.5 0 0 1 0 5c-.78 0-1.5-.5-2.5-.5Z",
  "M5 8v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8"
];

// The mug's body and foam, filled behind the outline of a filled mug.
const MUG_FILL_PATHS = [MUG_PATHS[3], "M5 8h12v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2Z"];

/** Mugs grow with larger text, up to twice their size, so they stay readable beside it. */
const MUG_MAX_SCALE = 2;

export function Mug({ color, size, filled = false }: { color: string; size: number; filled?: boolean }) {
  return (
    <Svg fill="none" height={size} stroke={color} strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} viewBox="0 0 24 24" width={size}>
      {filled ? MUG_FILL_PATHS.map((d) => <Path d={d} fill={color} fillOpacity={0.35} key={`fill-${d}`} stroke="none" />) : null}
      {MUG_PATHS.map((d) => <Path d={d} key={d} />)}
    </Svg>
  );
}

/**
 * The web's average rating as five mugs, filled to the average. The count
 * follows when there are ratings; screen readers hear the full summary.
 */
export function RatingMugs({ average, count, size: baseSize = 16 }: { average: number; count: number; size?: number }) {
  const { t, i18n } = useTranslation();
  const { colors } = useThemeColors();
  const { fontScale } = useWindowDimensions();
  const size = Math.round(baseSize * Math.min(Math.max(fontScale, 1), MUG_MAX_SCALE));
  const fills = mugFills(count > 0 ? average : 0);
  const label = ratingSummaryLabel(t, i18n.language, average, count);

  return (
    <View accessibilityLabel={label} accessibilityRole="image" accessible style={styles.row}>
      {fills.map((fill, index) => (
        <View key={index} style={{ height: size, width: size }}>
          <Mug color={colors.border} size={size} />
          {fill > 0 ? (
            <View style={[styles.fill, { width: size * mugFillWidth(fill) }]}>
              <Mug color={colors.accent} filled size={size} />
            </View>
          ) : null}
        </View>
      ))}
      {count > 0 ? (
        <Text importantForAccessibility="no" style={[styles.count, { color: colors.textMuted }]}>
          {`(${numberFormat(i18n.language).format(count)})`}
        </Text>
      ) : null}
    </View>
  );
}

export function ratingSummaryLabel(
  t: (key: string, options?: Record<string, unknown>) => string,
  locale: string,
  average: number,
  count: number
) {
  if (count <= 0) return t("mobileCommunity.noRatings");
  return t("mobileCommunity.ratingSummary", {
    average: numberFormat(locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 }).format(
      Math.min(Math.max(average, 0), 5)
    ),
    count
  });
}

const styles = StyleSheet.create({
  row: { alignItems: "center", flexDirection: "row", gap: 2 },
  fill: { left: 0, overflow: "hidden", position: "absolute", top: 0, bottom: 0 },
  count: { fontSize: typography.size.caption, marginLeft: 4 }
});
