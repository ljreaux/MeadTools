import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";

import {
  colorThemes,
  radii,
  spacing,
  typography
} from "@meadtools/design-tokens";

import { Button } from "@/components/button";
import {
  CalculatorNote,
  CalculatorScreen,
  CalculatorSection
} from "@/components/calculator-ui";
import {
  BatchFields,
  GoFermFields,
  GoFermResult,
  NutrientAmounts,
  NutrientSelectionFields,
  NutrientSettingsFields,
  YanResult,
  YeastFields
} from "@/components/nutrient-sections";
import { Pressable } from "@/components/pressable";
import { useThemeColors } from "@/hooks/useThemeColors";
import { useNutrientCalculator } from "@/tools/use-nutrient-calculator";

const STEPS = ["batch", "nutrients", "goFerm", "results"] as const;

/**
 * The nutrient calculator in the web calculator's steps, with the results on a
 * screen of their own so nothing needs a scroll back up. The same steps can
 * later sit inside the recipe builder.
 */
export default function NutrientCalculatorScreen() {
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const styles = createStyles(colors);
  const calc = useNutrientCalculator();
  const [step, setStep] = useState(0);
  const [showSettings, setShowSettings] = useState(false);
  const current = STEPS[step];
  const last = STEPS.length - 1;
  const scrollRef = useRef<ScrollView>(null);

  // Each step starts at its top, whether reached from the pinned bar or the buttons.
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [step]);

  return (
    // The step header (child 0) stays pinned while the step scrolls under it.
    <CalculatorScreen scrollRef={scrollRef} stickyHeaderIndices={[0]}>
      <View style={styles.progress}>
        <Text style={styles.stepCount}>
          {t("mobileTools.nutrients.stepOf", {
            step: step + 1,
            total: STEPS.length
          })}
        </Text>
        <Text accessibilityRole="header" style={styles.stepTitle}>
          {t(`mobileTools.nutrients.steps.${current}`)}
        </Text>
        <View accessibilityRole="tablist" style={styles.track}>
          {STEPS.map((key, index) => (
            <Pressable
              accessibilityLabel={`${t("mobileTools.nutrients.stepOf", { step: index + 1, total: STEPS.length })}, ${t(`mobileTools.nutrients.steps.${key}`)}`}
              accessibilityRole="tab"
              accessibilityState={{ selected: index === step }}
              key={key}
              onPress={() => setStep(index)}
              style={styles.segmentTouch}
            >
              <View
                style={[styles.segment, index <= step && styles.segmentReached]}
              />
            </Pressable>
          ))}
        </View>
      </View>

      {current === "batch" ? (
        <>
          <CalculatorSection title={t("batchDetails")} />
          <BatchFields calc={calc} />
          <CalculatorSection title={t("yeastDetails")} />
          <YeastFields calc={calc} />
        </>
      ) : current === "nutrients" ? (
        <>
          <CalculatorSection title={t("selectNutes")} />
          <NutrientSelectionFields calc={calc} />
          {/* Rarely needed and discouraged, so it sits at the bottom behind a link. */}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: showSettings }}
            onPress={() => setShowSettings((value) => !value)}
            style={styles.settingsLink}
          >
            <Text style={styles.settingsLinkText}>
              {t("other.settingsTitle")}
            </Text>
          </Pressable>
          {showSettings ? (
            <View style={styles.settings}>
              <CalculatorNote>{t("tipText.adjustYanValue")}</CalculatorNote>
              <NutrientSettingsFields calc={calc} />
            </View>
          ) : null}
        </>
      ) : current === "goFerm" ? (
        <>
          <CalculatorSection title={t("gfDetails")} />
          <GoFermFields calc={calc} />
        </>
      ) : (
        <>
          <YanResult calc={calc} />
          <NutrientAmounts calc={calc} />
          <GoFermResult calc={calc} />
        </>
      )}

      <View style={styles.nav}>
        <Button
          disabled={step === 0}
          grow
          label={t("buttonLabels.back")}
          onPress={() => setStep((value) => value - 1)}
        />
        {step < last ? (
          <Button
            grow
            label={
              step === last - 1
                ? t("mobileTools.nutrients.showResults")
                : t("buttonLabels.next")
            }
            onPress={() => setStep((value) => value + 1)}
            primary
          />
        ) : null}
      </View>
    </CalculatorScreen>
  );
}

function createStyles(colors: typeof colorThemes.light) {
  return StyleSheet.create({
    // Spans the screen's side padding so the pinned bar covers content edge to edge.
    progress: {
      backgroundColor: colors.background,
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      gap: spacing.xs,
      marginHorizontal: -spacing.xl,
      marginTop: -spacing.xl,
      paddingHorizontal: spacing.xl,
      paddingTop: spacing.xl
    },
    stepCount: {
      color: colors.textMuted,
      fontSize: typography.size.caption,
      fontWeight: typography.weight.bold,
      textTransform: "uppercase"
    },
    stepTitle: {
      color: colors.text,
      fontSize: typography.size.title,
      fontWeight: typography.weight.bold
    },
    track: { flexDirection: "row", gap: spacing.xs },
    // Thin bars with a 44 pt tall touch area each.
    segmentTouch: { flex: 1, justifyContent: "center", minHeight: 44 },
    segment: {
      backgroundColor: colors.border,
      borderRadius: radii.round,
      height: 6
    },
    segmentReached: { backgroundColor: colors.accent },
    settingsLink: {
      alignSelf: "flex-start",
      justifyContent: "center",
      minHeight: 44
    },
    settingsLinkText: {
      color: colors.textMuted,
      fontSize: typography.size.caption,
      fontWeight: typography.weight.bold,
      textDecorationLine: "underline"
    },
    settings: {
      borderColor: colors.border,
      borderRadius: radii.lg,
      borderWidth: 1,
      gap: spacing.md,
      padding: spacing.lg
    },
    nav: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.md,
      paddingTop: spacing.md
    }
  });
}
