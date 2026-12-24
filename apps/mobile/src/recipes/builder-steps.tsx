import { Button } from "@/components/button";
import { AppSymbol } from "@/components/app-symbol";
import { useEffect, useRef } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";

import {
  colorThemes,
  radii,
  spacing,
  typography
} from "@meadtools/design-tokens";
import type { RecipeDataV2 } from "@meadtools/schemas";

import { Pressable } from "@/components/pressable";
import { useThemeColors } from "@/hooks/useThemeColors";
import { formatCalculatorResult } from "@/tools/calculator-input";

import { BuilderRow, PINNED_TEXT_MAX_SCALE } from "./builder-ui";
import { useRecipeBuilder } from "./recipe-builder-provider";
import { summarizeDerivedRecipe } from "@meadtools/recipe-workflows/recipe-summary";

type Colors = typeof colorThemes.light;

/** The builder's steps, like the web builder's cards. */
export const BUILDER_STEPS = [
  "ingredients",
  "nutrients",
  "stabilizers",
  "additives",
  "notes"
] as const;
export type BuilderStep = (typeof BUILDER_STEPS)[number];

/**
 * The recipe's OG, FG, ABV and volume, pinned above every step so a change
 * shows its effect without scrolling. Values match the recipe page's targets.
 */
export function ResultsBar() {
  const { t, i18n } = useTranslation();
  const { colors } = useThemeColors();
  const styles = createStyles(colors);
  const { view } = useRecipeBuilder();
  const locale = i18n.language;
  const summary = summarizeDerivedRecipe(
    view.data as RecipeDataV2,
    view.derived
  );
  const { ogPrimary, abv } = view.derived;
  // The same thresholds as the results' warnings.
  const warning =
    (summary.og !== null && ogPrimary > 1.125) ||
    (summary.abv !== null && abv > 20);
  const gravity = (value: number | null) =>
    value === null ? null : formatCalculatorResult(locale, value, 3, true);
  const stats = [
    { key: "og", label: t("OG"), value: gravity(summary.og) },
    { key: "fg", label: t("FG"), value: gravity(summary.fg) },
    {
      key: "abv",
      label: t("ABV"),
      value:
        summary.abv === null
          ? null
          : `${formatCalculatorResult(locale, summary.abv, 1)}%`
    },
    {
      key: "volume",
      label: t(`units.${summary.volumeUnit}`, {
        defaultValue: summary.volumeUnit
      }),
      value:
        summary.bottlingVolume === null
          ? null
          : formatCalculatorResult(locale, summary.bottlingVolume, 2)
    }
  ];
  const unavailable = t("mobileRecipes.estimateUnavailable");

  return (
    <View
      accessibilityLabel={[
        t("mobileRecipes.builder.resultsBar"),
        ...stats.map((stat) => `${stat.label}: ${stat.value ?? unavailable}`)
      ].join(", ")}
      accessibilityLiveRegion="polite"
      accessible
      style={styles.bar}
    >
      {warning ? (
        <AppSymbol
          name={{ ios: "exclamationmark.triangle.fill", android: "warning" }}
          size={18}
          tintColor={colors.onAccent}
        />
      ) : null}
      {stats.map((stat) => (
        <View key={stat.key} style={styles.stat}>
          <Text
            adjustsFontSizeToFit
            maxFontSizeMultiplier={PINNED_TEXT_MAX_SCALE}
            minimumFontScale={0.7}
            numberOfLines={1}
            style={styles.value}
          >
            {stat.value ?? "—"}
          </Text>
          <Text
            maxFontSizeMultiplier={PINNED_TEXT_MAX_SCALE}
            numberOfLines={1}
            style={styles.label}
          >
            {stat.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Tabs for the builder's steps; any step can be opened directly. */
export function StepTabs({
  value,
  onChange
}: {
  value: BuilderStep;
  onChange: (step: BuilderStep) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const styles = createStyles(colors);
  const scrollRef = useRef<ScrollView>(null);
  const tabX = useRef<Partial<Record<BuilderStep, number>>>({});
  // Keeps the selected tab in view when the tabs are wider than the screen:
  // on a step change, and once the tabs are first laid out.
  const showTab = (x: number, animated: boolean) =>
    scrollRef.current?.scrollTo({ x: Math.max(0, x - spacing.lg), animated });
  useEffect(() => {
    const x = tabX.current[value];
    if (x !== undefined)
      scrollRef.current?.scrollTo({
        x: Math.max(0, x - spacing.lg),
        animated: true
      });
  }, [value]);
  return (
    <ScrollView
      accessibilityLabel={t("mobileRecipes.builder.stepsLabel")}
      accessibilityRole="tablist"
      contentContainerStyle={styles.tabs}
      horizontal
      ref={scrollRef}
      showsHorizontalScrollIndicator={false}
      style={styles.tabsScroll}
    >
      {BUILDER_STEPS.map((step) => {
        const selected = step === value;
        return (
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            key={step}
            onLayout={(event) => {
              const first = tabX.current[step] === undefined;
              tabX.current[step] = event.nativeEvent.layout.x;
              if (first && selected) showTab(event.nativeEvent.layout.x, false);
            }}
            onPress={() => onChange(step)}
            style={({ pressed }) => [
              styles.tab,
              selected && styles.tabSelected,
              pressed && styles.pressed
            ]}
          >
            <Text
              maxFontSizeMultiplier={PINNED_TEXT_MAX_SCALE}
              style={[styles.tabText, selected && styles.tabTextSelected]}
            >
              {t(`mobileRecipes.builder.steps.${step}`)}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Back and Next at the end of a step, like the web builder's card buttons. */
export function StepFooter({
  value,
  onChange,
  saveLabel,
  saving,
  onSave
}: {
  value: BuilderStep;
  onChange: (step: BuilderStep) => void;
  /** The last step ends with the header's Save. */
  saveLabel: string;
  saving: boolean;
  onSave: () => void;
}) {
  const { t } = useTranslation();
  const index = BUILDER_STEPS.indexOf(value);
  const previous = BUILDER_STEPS[index - 1];
  const next = BUILDER_STEPS[index + 1];
  const stepName = (step: BuilderStep) =>
    t(`mobileRecipes.builder.steps.${step}`);
  return (
    <BuilderRow>
      {previous ? (
        <Button
          grow
          label={t("mobileRecipes.builder.previousStep", {
            step: stepName(previous)
          })}
          onPress={() => onChange(previous)}
        />
      ) : null}
      {next ? (
        <Button
          grow
          label={t("mobileRecipes.builder.nextStep", { step: stepName(next) })}
          onPress={() => onChange(next)}
          primary
        />
      ) : (
        <Button
          disabled={saving}
          grow
          label={saveLabel}
          onPress={onSave}
          primary
        />
      )}
    </BuilderRow>
  );
}

function createStyles(colors: Colors) {
  return StyleSheet.create({
    bar: {
      alignItems: "center",
      backgroundColor: colors.accent,
      borderRadius: radii.lg,
      flexDirection: "row",
      gap: spacing.xs,
      marginHorizontal: spacing.lg,
      marginTop: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm
    },
    stat: { alignItems: "center", flex: 1, minWidth: 0 },
    value: {
      color: colors.onAccent,
      fontSize: typography.size.action + 1,
      fontVariant: ["tabular-nums"],
      fontWeight: typography.weight.bold
    },
    label: { color: colors.onAccent, fontSize: typography.size.caption - 2 },
    tabsScroll: { flexGrow: 0 },
    // Close together, so the last step shows without scrolling on a wide phone and peeks in on others.
    tabs: {
      gap: spacing.xs,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm
    },
    tab: {
      borderColor: colors.border,
      borderRadius: radii.round,
      borderWidth: 1,
      justifyContent: "center",
      minHeight: 36,
      paddingHorizontal: 6
    },
    tabSelected: { backgroundColor: colors.accent, borderColor: colors.accent },
    tabText: {
      color: colors.text,
      fontSize: typography.size.caption,
      fontWeight: typography.weight.bold
    },
    tabTextSelected: { color: colors.onAccent },
    pressed: { opacity: 0.6 }
  });
}
