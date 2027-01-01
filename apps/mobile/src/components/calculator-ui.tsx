import { type ReactNode, type Ref } from "react";
import {
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  useWindowDimensions,
  View
} from "react-native";
import { useTranslation } from "react-i18next";

import { isImplausibleAbv } from "@meadtools/core/extra-calculators";
import {
  colorThemes,
  radii,
  spacing,
  typography
} from "@meadtools/design-tokens";

import { Pressable } from "@/components/pressable";
import { useThemeColors } from "@/hooks/useThemeColors";
import { useAndroidKeyboardInset } from "@/layout/keyboard-inset";
import { useScrollContentWidth } from "@/layout/use-content-width";
import {
  formatCalculatorResult,
  localizeDecimalText
} from "@/tools/calculator-input";

type Colors = typeof colorThemes.light;

function useStyles() {
  const { colors } = useThemeColors();
  return { colors, styles: createStyles(colors) };
}

/**
 * Scrolling screen for a calculator; the keyboard never hides a focused field.
 * `stickyHeaderIndices` keeps those children pinned to the top while scrolling.
 */
export function CalculatorScreen({
  children,
  scrollRef,
  stickyHeaderIndices
}: {
  children: ReactNode;
  scrollRef?: Ref<ScrollView>;
  stickyHeaderIndices?: number[];
}) {
  const { styles } = useStyles();
  const contentWidth = useScrollContentWidth("readable", spacing.xl);
  const { containerRef, inset } = useAndroidKeyboardInset();
  // iOS insets the scroll view itself. On Android the padding shrinks the
  // scroll view, which scrolls the focused field back into view.
  return (
    <View ref={containerRef} style={[styles.screen, { paddingBottom: inset }]}>
      <ScrollView
        automaticallyAdjustKeyboardInsets
        onLayout={contentWidth.onLayout}
        contentContainerStyle={[styles.content, contentWidth.style]}
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        ref={scrollRef}
        stickyHeaderIndices={stickyHeaderIndices}
        style={styles.screen}
      >
        {children}
      </ScrollView>
    </View>
  );
}

export function CalculatorField({
  label,
  children,
  hint,
  warning
}: {
  label: string;
  children: ReactNode;
  hint?: string | null;
  warning?: string | null;
}) {
  const { styles } = useStyles();
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {children}
      {warning ? (
        <Text accessibilityLiveRegion="polite" style={styles.warning}>
          {warning}
        </Text>
      ) : hint ? (
        <Text style={styles.hint}>{hint}</Text>
      ) : null}
    </View>
  );
}

/** A number field. Values filled in with a decimal point show the language's separator. */
export function DecimalInput({
  label,
  value,
  onChangeText,
  invalid = false,
  compact = false
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  invalid?: boolean;
  /** A smaller field, for several inputs in one row. */
  compact?: boolean;
}) {
  const { colors, styles } = useStyles();
  const { i18n } = useTranslation();
  return (
    <TextInput
      accessibilityLabel={label}
      inputMode="decimal"
      keyboardType="decimal-pad"
      onChangeText={onChangeText}
      placeholderTextColor={colors.placeholder}
      selectTextOnFocus
      style={[
        styles.input,
        compact && styles.inputCompact,
        invalid && styles.inputInvalid
      ]}
      value={localizeDecimalText(i18n.language, value)}
    />
  );
}

/** A decimal input with a unit toggle beside it. */
export function InputRow({ children }: { children: ReactNode }) {
  const { styles } = useStyles();
  return <View style={styles.row}>{children}</View>;
}

export function Grow({ children }: { children: ReactNode }) {
  const { styles } = useStyles();
  return <View style={styles.grow}>{children}</View>;
}

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  optionLabel,
  compact = false
}: {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (next: T) => void;
  optionLabel: (option: T) => string;
  /** A shorter control for toolbars, such as a list's sort order. */
  compact?: boolean;
}) {
  const { styles } = useStyles();
  return (
    <View
      accessibilityLabel={label}
      accessibilityRole="radiogroup"
      style={[styles.segments, compact && styles.segmentsCompact]}
    >
      {options.map((option) => {
        const selected = option === value;
        return (
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            key={option}
            onPress={() => onChange(option)}
            style={[styles.segment, selected && styles.segmentSelected]}
          >
            {/* Segment labels need short translations; long ones shrink first. */}
            <Text
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              numberOfLines={1}
              style={[
                styles.segmentText,
                compact && styles.segmentTextCompact,
                selected && styles.segmentTextSelected
              ]}
            >
              {optionLabel(option)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export type ResultValue = { label: string; value: string | null };

/**
 * The calculator's answer, shown above the inputs so the keyboard never covers
 * it. A `null` value is shown as a dash until every input is a number.
 */

/** From this text scale, side-by-side parts stack (like the brew list's heading). */
const STACK_TEXT_SCALE = 1.35;

export function ResultCard({
  title,
  values,
  tone = "normal",
  note
}: {
  title?: string;
  values: readonly ResultValue[];
  tone?: "normal" | "error";
  note?: string | null;
}) {
  const { styles } = useStyles();
  const { t } = useTranslation();
  const { fontScale } = useWindowDimensions();
  // With large text the values sit one per row, so labels wrap between words.
  const stacked = fontScale >= STACK_TEXT_SCALE;
  const shown = values.map((item) => ({ ...item, text: item.value ?? "—" }));
  const summary = [
    title,
    ...shown.map((item) =>
      item.value === null
        ? `${item.label}: ${t("mobileTools.result.unavailable")}`
        : `${item.label}: ${item.text}`
    ),
    note
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <View
      accessibilityLabel={summary}
      accessible
      style={[styles.result, tone === "error" && styles.resultError]}
    >
      {title ? <Text style={styles.resultTitle}>{title}</Text> : null}
      <View
        style={[styles.resultValues, stacked && styles.resultValuesStacked]}
      >
        {shown.map((item, index) => (
          <View
            key={item.label}
            style={[
              styles.resultItem,
              stacked && styles.resultItemStacked,
              index > 0 &&
                (stacked ? styles.resultDividerStacked : styles.resultDivider)
            ]}
          >
            <Text
              adjustsFontSizeToFit
              numberOfLines={1}
              style={styles.resultValue}
            >
              {item.text}
            </Text>
            <Text style={styles.resultLabel}>{item.label}</Text>
          </View>
        ))}
      </View>
      {note ? (
        <Text
          style={[
            styles.resultNote,
            tone === "error" && styles.resultNoteError
          ]}
        >
          {note}
        </Text>
      ) : null}
    </View>
  );
}

/** ABV and Delle units, flagged like the web when fermentation cannot reach it. */
export function AbvResult({
  abv
}: {
  abv: { abvPercent: number; delle: number } | null;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const implausible = abv !== null && isImplausibleAbv(abv.abvPercent);
  const tooHigh = abv !== null && implausible && abv.abvPercent > 0;

  return (
    <ResultCard
      note={tooHigh ? t("tipText.abvSeriousWarning") : null}
      tone={implausible ? "error" : "normal"}
      values={[
        {
          label: t("ABV"),
          value: abv
            ? `${formatCalculatorResult(locale, abv.abvPercent, 2)}%`
            : null
        },
        {
          label: t("DU"),
          value: abv ? formatCalculatorResult(locale, abv.delle, 0) : null
        }
      ]}
    />
  );
}

/**
 * Choice chips, for options too long or many for a segmented control. They
 * continue on the next line; for more than about eight, use `ChoiceMenu`.
 */
export function Chips<T extends string>({
  label,
  options,
  value,
  onChange,
  optionLabel,
  compact = false
}: {
  label: string;
  options: readonly T[];
  value: T | null;
  onChange: (next: T) => void;
  optionLabel: (option: T) => string;
  /** Shorter chips, matching a compact segmented control. */
  compact?: boolean;
}) {
  const { styles } = useStyles();
  return (
    <View
      accessibilityLabel={label}
      accessibilityRole="radiogroup"
      style={styles.chips}
    >
      {options.map((option) => {
        const selected = option === value;
        return (
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            key={option}
            onPress={() => onChange(option)}
            style={[
              styles.chip,
              compact && styles.chipCompact,
              selected && styles.segmentSelected
            ]}
          >
            <Text
              style={[
                styles.segmentText,
                compact && styles.segmentTextCompact,
                selected && styles.segmentTextSelected
              ]}
            >
              {optionLabel(option)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A section heading inside a calculator. */
export function CalculatorSection({ title }: { title: string }) {
  const { styles } = useStyles();
  return (
    <Text accessibilityRole="header" style={styles.section}>
      {title}
    </Text>
  );
}

/** A labelled switch; the whole row toggles it for touch and screen readers. */
export function CalculatorSwitch({
  label,
  value,
  onValueChange,
  disabled = false
}: {
  label: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  const { styles } = useStyles();
  const { fontScale } = useWindowDimensions();
  // With large text the switch sits under its label, so long words keep the full width.
  const stacked = fontScale >= STACK_TEXT_SCALE;
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => onValueChange(!value)}
      style={[styles.switchRow, stacked && styles.switchRowStacked]}
    >
      <Text style={[styles.label, !stacked && styles.grow]}>{label}</Text>
      <Switch
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        disabled={disabled}
        onValueChange={onValueChange}
        // React Native puts a switch at the top of its row unless told otherwise.
        style={stacked ? undefined : styles.switch}
        value={value}
      />
    </Pressable>
  );
}

export function CalculatorLink({
  label,
  onPress
}: {
  label: string;
  onPress: () => void;
}) {
  const { styles } = useStyles();
  return (
    <Pressable
      accessibilityRole="link"
      onPress={onPress}
      style={({ pressed }) => [styles.link, pressed && styles.pressed]}
    >
      <Text style={styles.linkText}>{label}</Text>
    </Pressable>
  );
}

export function CalculatorNote({ children }: { children: string }) {
  const { styles } = useStyles();
  return <Text style={styles.hint}>{children}</Text>;
}

function createStyles(colors: Colors) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    content: { gap: spacing.lg, padding: spacing.xl },
    field: { gap: spacing.sm },
    label: {
      color: colors.text,
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold
    },
    hint: { color: colors.textMuted, fontSize: typography.size.caption },
    warning: {
      color: colors.error,
      fontSize: typography.size.caption,
      fontWeight: typography.weight.bold
    },
    row: { alignItems: "stretch", flexDirection: "row", gap: spacing.md },
    switchRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.md,
      minHeight: 44
    },
    switch: { alignSelf: "center" },
    switchRowStacked: {
      alignItems: "flex-start",
      flexDirection: "column",
      gap: spacing.sm
    },
    chips: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.sm,
      paddingVertical: spacing.xs
    },
    chip: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.round,
      borderWidth: 1,
      justifyContent: "center",
      maxWidth: "100%",
      minHeight: 44,
      paddingHorizontal: spacing.lg
    },
    chipCompact: { minHeight: 36, paddingHorizontal: spacing.md },
    section: {
      color: colors.textMuted,
      fontSize: typography.size.caption,
      fontWeight: typography.weight.bold,
      paddingTop: spacing.sm,
      textTransform: "uppercase"
    },
    grow: { flex: 1 },
    input: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.lg,
      borderWidth: 1,
      color: colors.text,
      fontSize: typography.size.title,
      fontVariant: ["tabular-nums"],
      fontWeight: typography.weight.bold,
      minHeight: 52,
      paddingHorizontal: spacing.lg
    },
    inputCompact: {
      fontSize: typography.size.action + 1,
      minHeight: 44,
      paddingHorizontal: spacing.md
    },
    inputInvalid: { borderColor: colors.error, borderWidth: 2 },
    segments: {
      borderColor: colors.border,
      borderRadius: radii.lg,
      borderWidth: 1,
      flexDirection: "row",
      minHeight: 52,
      overflow: "hidden"
    },
    segmentsCompact: { borderRadius: radii.md, minHeight: 36 },
    segmentTextCompact: { fontSize: typography.size.caption },
    segment: {
      alignItems: "center",
      backgroundColor: colors.surface,
      flex: 1,
      justifyContent: "center",
      minWidth: 56,
      paddingHorizontal: spacing.md
    },
    segmentSelected: { backgroundColor: colors.accent },
    segmentText: {
      color: colors.text,
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold
    },
    segmentTextSelected: { color: colors.onAccent },
    result: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.lg,
      borderWidth: 1,
      gap: spacing.sm,
      padding: spacing.lg
    },
    resultError: { borderColor: colors.error, borderWidth: 2 },
    resultTitle: {
      color: colors.text,
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold,
      textAlign: "center"
    },
    resultValues: { flexDirection: "row" },
    resultItem: {
      alignItems: "center",
      flex: 1,
      gap: spacing.xs,
      paddingHorizontal: spacing.sm
    },
    resultDivider: { borderLeftColor: colors.border, borderLeftWidth: 1 },
    resultValuesStacked: { flexDirection: "column", gap: spacing.sm },
    resultItemStacked: { flex: 0, paddingTop: spacing.sm },
    resultDividerStacked: { borderTopColor: colors.border, borderTopWidth: 1 },
    resultValue: {
      color: colors.text,
      fontSize: typography.size.title,
      fontVariant: ["tabular-nums"],
      fontWeight: typography.weight.bold
    },
    resultLabel: {
      color: colors.textMuted,
      fontSize: typography.size.caption,
      textAlign: "center"
    },
    resultNote: {
      color: colors.textMuted,
      fontSize: typography.size.caption,
      textAlign: "center"
    },
    resultNoteError: {
      color: colors.error,
      fontWeight: typography.weight.bold
    },
    link: { justifyContent: "center", minHeight: 44 },
    linkText: {
      color: colors.text,
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold,
      textDecorationLine: "underline"
    },
    pressed: { opacity: 0.7 }
  });
}
