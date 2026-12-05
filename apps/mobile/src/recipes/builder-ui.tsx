import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";

import { colorThemes, radii, spacing, typography } from "@meadtools/design-tokens";

import { useThemeColors } from "@/hooks/useThemeColors";

type Colors = typeof colorThemes.light;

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

/** Two equal columns, such as weight and volume, that stack on narrow screens. */
export function BuilderColumns({ children }: { children: ReactNode }) {
  const { styles } = useBuilderStyles();
  return (
    <View style={styles.columns}>
      {(Array.isArray(children) ? children : [children]).map((child, index) => (
        <View key={index} style={styles.column}>
          {child}
        </View>
      ))}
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
        primary && styles.primary,
        (pressed || disabled) && styles.dim
      ]}
    >
      <Text style={[styles.buttonText, primary && styles.primaryText, destructive && styles.error]}>{label}</Text>
    </Pressable>
  );
}

/** A plain text field, such as an ingredient name or a note. */
export function BuilderInput(props: TextInputProps) {
  const { colors, styles } = useBuilderStyles();
  return (
    <TextInput
      placeholderTextColor={colors.placeholder}
      style={[styles.input, props.multiline && styles.inputMultiline]}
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
    grow: { flexBasis: "28%", flexGrow: 1 },
    columns: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
    column: { flexBasis: 140, flexGrow: 1, flexShrink: 1, justifyContent: "flex-end", minWidth: 0 },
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
    value: { flexBasis: "45%", flexGrow: 1, gap: 2 },
    valueLabel: { color: colors.textMuted, fontSize: typography.size.caption },
    valueText: {
      color: colors.text,
      fontSize: typography.size.title - 6,
      fontVariant: ["tabular-nums"],
      fontWeight: typography.weight.bold
    },
    valueUnit: { color: colors.textMuted, fontSize: typography.size.body, fontWeight: typography.weight.regular }
  });
}
