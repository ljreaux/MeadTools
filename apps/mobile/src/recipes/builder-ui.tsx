import type { SymbolViewProps } from "expo-symbols";
import { AppSymbol } from "@/components/app-symbol";
import { useState, type ReactNode, type Ref } from "react";
import { StyleSheet, Text, TextInput, useWindowDimensions, View, type TextInputProps } from "react-native";
import { useTranslation } from "react-i18next";

import { colorThemes, radii, spacing, typography } from "@meadtools/design-tokens";

import { DisclosureIcon } from "@/components/disclosure-icon";
import { useFormField } from "@/components/form-fields";
import { Pressable } from "@/components/pressable";
import { useThemeColors } from "@/hooks/useThemeColors";

type Colors = typeof colorThemes.light;

/**
 * Text in the builder's pinned bar, step tabs and header buttons stops
 * growing here, so the steps keep room to scroll at the largest text sizes
 * (like the charts' axis labels).
 */
export const PINNED_TEXT_MAX_SCALE = 1.5;
/** From this text scale, side-by-side parts stack (like the brew list's heading). */
const STACK_TEXT_SCALE = 1.35;

export function useBuilderStyles() {
  const { colors } = useThemeColors();
  return { colors, styles: createStyles(colors) };
}

/** One part of the builder, such as an ingredient or the results. */
export function BuilderCard({ children, tone = "normal" }: { children: ReactNode; tone?: "normal" | "error" }) {
  const { styles } = useBuilderStyles();
  return <View style={[styles.card, tone === "error" && styles.cardError]}>{children}</View>;
}

export function BuilderHeading({ children }: { children: string }) {
  const { styles } = useBuilderStyles();
  return (
    <Text accessibilityRole="header" style={styles.heading}>
      {children}
    </Text>
  );
}

export function BuilderText({ children, kind = "body" }: { children: ReactNode; kind?: "body" | "muted" | "error" }) {
  const { styles } = useBuilderStyles();
  return (
    <Text accessibilityLiveRegion={kind === "error" ? "polite" : undefined} style={[styles.body, styles[kind]]}>
      {children}
    </Text>
  );
}

export function BuilderRow({ children }: { children: ReactNode }) {
  const { styles } = useBuilderStyles();
  return <View style={styles.row}>{children}</View>;
}

/** Two equal columns, such as weight and volume, that stack on narrow screens and with large text. */
export function BuilderColumns({ children }: { children: ReactNode }) {
  const { styles } = useBuilderStyles();
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale >= STACK_TEXT_SCALE;
  return (
    <View style={styles.columns}>
      {(Array.isArray(children) ? children : [children]).map((child, index) => (
        <View key={index} style={[styles.column, stacked && styles.columnStacked]}>
          {child}
        </View>
      ))}
    </View>
  );
}

/**
 * A number field with its unit picker beside it. With large text the unit
 * moves under the field, so the number has the full width.
 */
export function BuilderAmountRow({ field, unit }: { field: ReactNode; unit: ReactNode }) {
  const { styles } = useBuilderStyles();
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale >= STACK_TEXT_SCALE;
  return (
    <View style={[styles.amountRow, stacked && styles.amountRowStacked]}>
      <View style={!stacked && styles.amountField}>{field}</View>
      <View style={stacked ? styles.amountUnitStacked : styles.amountUnit}>{unit}</View>
    </View>
  );
}

export function BuilderButton({
  label,
  accessibilityLabel,
  onPress,
  disabled = false,
  primary = false,
  destructive = false,
  grow = false,
  expanded
}: {
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  disabled?: boolean;
  primary?: boolean;
  destructive?: boolean;
  grow?: boolean;
  /** For a button that shows or hides a section. */
  expanded?: boolean;
}) {
  const { styles } = useBuilderStyles();
  const { fontScale } = useWindowDimensions();
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ disabled, expanded }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        grow && styles.grow,
        // Paired buttons each take a row with large text, so labels wrap between words.
        grow && fontScale >= STACK_TEXT_SCALE && styles.growStacked,
        primary && styles.primary,
        (pressed || disabled) && styles.dim
      ]}
    >
      <Text style={[styles.buttonText, primary && styles.primaryText, destructive && styles.error]}>{label}</Text>
    </Pressable>
  );
}

/** A plain text field, such as an ingredient name or a note. */
export function BuilderInput({ invalid = false, ref, ...props }: TextInputProps & { invalid?: boolean; ref?: Ref<TextInput> }) {
  const { colors, styles } = useBuilderStyles();
  const input = useFormField(invalid, ref);
  return (
    <TextInput
      ref={input}
      placeholderTextColor={colors.placeholder}
      style={[styles.input, props.multiline && styles.inputMultiline, invalid && styles.cardError]}
      {...props}
    />
  );
}

/** A calculated value with its label, like the web builder's results. */
export function BuilderValue({
  label,
  value,
  unit,
  hideLabel = false
}: {
  label: string;
  value: string;
  unit?: string;
  /** For a value under a field label that already names it. */
  hideLabel?: boolean;
}) {
  const { styles } = useBuilderStyles();
  // Some shared result labels end in a colon already ("Estimated OG:").
  const spokenLabel = label.replace(/\s*[:：]\s*$/, "");
  return (
    <View accessibilityLabel={`${spokenLabel}: ${value}${unit ? ` ${unit}` : ""}`} accessible style={styles.value}>
      {hideLabel ? null : <Text style={styles.valueLabel}>{label}</Text>}
      <Text adjustsFontSizeToFit numberOfLines={1} style={styles.valueText}>
        {value}
        {unit ? <Text style={styles.valueUnit}> {unit}</Text> : null}
      </Text>
    </View>
  );
}

/** A small label above a group of lines, such as "Primary" or "Secondary". */
export function BuilderGroupLabel({ children }: { children: string }) {
  const { styles } = useBuilderStyles();
  return (
    <Text accessibilityRole="header" style={styles.groupLabel}>
      {children}
    </Text>
  );
}

/** A 44 pt icon button, labeled for screen readers, such as the header's settings. */
export function BuilderIconButton({
  icon,
  label,
  onPress,
  disabled = false
}: {
  icon: SymbolViewProps["name"];
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { colors, styles } = useBuilderStyles();
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={4}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, (pressed || disabled) && styles.dim]}
    >
      <AppSymbol name={icon} size={22} tintColor={colors.text} />
    </Pressable>
  );
}

/** Explanatory text kept behind a "More info" toggle, so the builder stays short. */
export function BuilderInfo({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { colors, styles } = useBuilderStyles();
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.info}>
      <Pressable
        // Android would otherwise read the icon as an empty part (", More info").
        accessibilityLabel={t("mobileRecipes.builder.moreInfo")}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        hitSlop={4}
        onPress={() => setOpen((current) => !current)}
        style={({ pressed }) => [styles.infoToggle, pressed && styles.dim]}
      >
        <AppSymbol name={{ ios: "info.circle", android: "info" }} size={16} tintColor={colors.textMuted} />
        <Text style={styles.muted}>{t("mobileRecipes.builder.moreInfo")}</Text>
        <DisclosureIcon open={open} size={18} />
      </Pressable>
      {open ? <View style={styles.infoBody}>{children}</View> : null}
    </View>
  );
}

/**
 * One line of a list (an ingredient or additive) as a short row: its name and
 * amount, with its fields opening below when tapped and its actions behind ⋮.
 */
export function BuilderLine({
  title,
  detail,
  amount,
  amountDetail,
  accessibilityLabel,
  expanded,
  onToggle,
  menu,
  children
}: {
  title: string;
  detail?: string | null;
  amount?: string | null;
  amountDetail?: string | null;
  accessibilityLabel: string;
  expanded: boolean;
  onToggle: () => void;
  /** The ⋮ button. */
  menu: ReactNode;
  /** The line's fields, shown while expanded. */
  children: ReactNode;
}) {
  const { styles } = useBuilderStyles();
  const { fontScale } = useWindowDimensions();
  // With large text the amount moves under the name and the text wraps, so
  // neither is cut to a few letters.
  const stacked = fontScale >= STACK_TEXT_SCALE;
  const lines = stacked ? undefined : 1;
  const name = (
    <View style={styles.lineName}>
      <Text numberOfLines={lines} style={styles.lineTitle}>{title}</Text>
      {detail ? <Text numberOfLines={lines} style={styles.lineDetail}>{detail}</Text> : null}
    </View>
  );
  const amounts = amount ? (
    <View style={[styles.lineAmount, stacked && styles.lineAmountStacked]}>
      <Text numberOfLines={lines} style={styles.lineAmountText}>{amount}</Text>
      {amountDetail ? <Text numberOfLines={lines} style={styles.lineDetail}>{amountDetail}</Text> : null}
    </View>
  ) : null;
  return (
    <View style={[styles.line, expanded && styles.lineOpen]}>
      <View style={styles.lineRow}>
        <Pressable
          accessibilityLabel={accessibilityLabel}
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          onPress={onToggle}
          style={({ pressed }) => [styles.lineMain, pressed && styles.dim]}
        >
          {stacked ? (
            <View style={styles.lineStack}>
              {name}
              {amounts}
            </View>
          ) : (
            <>
              {name}
              {amounts}
            </>
          )}
          <DisclosureIcon open={expanded} />
        </Pressable>
        {menu}
      </View>
      {expanded ? <View style={styles.lineFields}>{children}</View> : null}
    </View>
  );
}

/** A row that opens another screen, such as the recipe settings. */
export function BuilderLink({ title, detail, onPress }: { title: string; detail?: string; onPress: () => void }) {
  const { styles } = useBuilderStyles();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.line, styles.lineRow, styles.linkRow, pressed && styles.dim]}
    >
      <View style={styles.lineName}>
        <Text style={styles.lineTitle}>{title}</Text>
        {detail ? <Text style={styles.lineDetail}>{detail}</Text> : null}
      </View>
      <Text importantForAccessibility="no" style={styles.lineChevron}>›</Text>
    </Pressable>
  );
}

function createStyles(colors: Colors) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.lg,
      borderWidth: 1,
      gap: spacing.md,
      padding: spacing.lg
    },
    cardError: { borderColor: colors.error, borderWidth: 2 },
    heading: { color: colors.text, fontSize: typography.size.action, fontWeight: typography.weight.bold },
    body: { color: colors.text, fontSize: typography.size.body },
    muted: { color: colors.textMuted, fontSize: typography.size.caption },
    error: { color: colors.error },
    row: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
    grow: { flexGrow: 1, width: "28%" },
    growStacked: { width: "100%" },
    columns: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
    column: { flexBasis: 140, flexGrow: 1, flexShrink: 1, justifyContent: "flex-end", minWidth: 0 },
    columnStacked: { flexBasis: "100%" },
    amountRow: { alignItems: "stretch", flexDirection: "row", gap: spacing.md },
    amountRowStacked: { flexDirection: "column" },
    amountField: { flex: 1 },
    // A row, so the unit button is as tall as the field.
    amountUnit: { flexDirection: "row" },
    amountUnitStacked: { alignSelf: "flex-start" },
    button: {
      alignItems: "center",
      backgroundColor: colors.background,
      borderColor: colors.border,
      borderRadius: radii.md,
      borderWidth: 1,
      justifyContent: "center",
      minHeight: 44,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm
    },
    buttonText: {
      color: colors.text,
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold,
      textAlign: "center"
    },
    primary: { backgroundColor: colors.accent, borderColor: colors.accent },
    primaryText: { color: colors.onAccent },
    dim: { opacity: 0.5 },
    input: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.lg,
      borderWidth: 1,
      color: colors.text,
      fontSize: typography.size.body,
      minHeight: 52,
      paddingHorizontal: spacing.lg
    },
    inputMultiline: { minHeight: 88, paddingVertical: spacing.md, textAlignVertical: "top" },
    value: { flexGrow: 1, gap: 2, width: "45%" },
    valueLabel: { color: colors.textMuted, fontSize: typography.size.caption },
    valueText: {
      color: colors.text,
      fontSize: typography.size.title - 6,
      fontVariant: ["tabular-nums"],
      fontWeight: typography.weight.bold
    },
    valueUnit: { color: colors.textMuted, fontSize: typography.size.body, fontWeight: typography.weight.regular },
    groupLabel: {
      color: colors.textMuted,
      fontSize: typography.size.caption,
      fontWeight: typography.weight.bold,
      marginBottom: -spacing.sm,
      textTransform: "uppercase"
    },
    iconButton: { alignItems: "center", height: 44, justifyContent: "center", width: 44 },
    info: { gap: spacing.sm },
    infoToggle: { alignItems: "center", alignSelf: "flex-start", flexDirection: "row", gap: spacing.xs, minHeight: 32 },
    infoBody: { gap: spacing.sm },
    line: { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth * 2 },
    lineOpen: { paddingBottom: spacing.md },
    lineRow: { alignItems: "center", flexDirection: "row" },
    lineMain: { alignItems: "center", flex: 1, flexDirection: "row", gap: spacing.md, minHeight: 56, paddingVertical: spacing.sm },
    lineName: { flex: 1, gap: 2, minWidth: 0 },
    lineTitle: { color: colors.text, fontSize: typography.size.body, fontWeight: typography.weight.medium },
    lineDetail: { color: colors.textMuted, fontSize: typography.size.caption },
    lineAmount: { alignItems: "flex-end", flexShrink: 0, gap: 2, maxWidth: "45%" },
    lineAmountStacked: { alignItems: "flex-start", maxWidth: "100%" },
    lineStack: { flex: 1, gap: spacing.xs, minWidth: 0 },
    lineAmountText: {
      color: colors.text,
      fontSize: typography.size.body,
      fontVariant: ["tabular-nums"],
      fontWeight: typography.weight.bold
    },
    lineChevron: { color: colors.textMuted, fontSize: typography.size.body },
    lineFields: {
      backgroundColor: colors.background === colorThemes.dark.background ? "rgba(255, 255, 255, 0.06)" : "rgba(0, 0, 0, 0.06)",
      borderRadius: radii.lg,
      gap: spacing.md,
      padding: spacing.md
    },
    linkRow: { gap: spacing.md, minHeight: 56, paddingVertical: spacing.sm }
  });
}
