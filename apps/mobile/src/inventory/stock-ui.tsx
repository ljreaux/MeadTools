import type { ReactNode, Ref } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text, TextInput, View, useWindowDimensions, type TextInputProps } from "react-native";

import { colorThemes, radii, spacing, typography } from "@meadtools/design-tokens";

import { AppSymbol } from "@/components/app-symbol";
import { FormFields, useFormField } from "@/components/form-fields";
import { Pressable } from "@/components/pressable";
import { useThemeColors } from "@/hooks/useThemeColors";

export function useStockStyles() {
  return createStyles(useThemeColors().colors);
}

export function StockCard({ children }: { children: ReactNode }) {
  const styles = useStockStyles();
  return <View style={styles.card}>{children}</View>;
}

export function StockText({
  children,
  kind = "body"
}: {
  children: ReactNode;
  kind?: "body" | "heading" | "muted" | "error";
}) {
  const styles = useStockStyles();
  return (
    <Text
      accessibilityRole={kind === "heading" ? "header" : undefined}
      accessibilityLiveRegion={kind === "error" ? "polite" : undefined}
      style={[styles.body, styles[kind]]}
    >
      {children}
    </Text>
  );
}

/** The fields of a form, spaced like the brew entry form. */
export function StockForm({ children, attempt }: { children: ReactNode; attempt?: number }) {
  return (
    <FormFields attempt={attempt}>
      <View style={formStyles.form}>{children}</View>
    </FormFields>
  );
}

export function StockInput({ invalid = false, ref, ...props }: TextInputProps & {
  ref?: Ref<TextInput>;
  /** Marks the field the save stopped at. */
  invalid?: boolean;
}) {
  const { colors } = useThemeColors();
  const styles = useStockStyles();
  const input = useFormField(invalid, ref);
  return (
    <TextInput
      ref={input}
      placeholderTextColor={colors.placeholder}
      style={[styles.input, props.multiline && styles.inputMultiline, invalid && styles.inputInvalid]}
      {...props}
    />
  );
}

/**
 * A form's Save and Cancel, one above the other at full width, like the brew
 * entry form.
 */
export function StockFormActions({ label, onSave, onCancel, cancelLabel, busy = false, disabled = false }: {
  label: string;
  onSave: () => void;
  onCancel?: () => void;
  /** For a step whose Cancel goes back rather than discarding, such as a review. */
  cancelLabel?: string;
  busy?: boolean;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const styles = useStockStyles();
  return (
    <View style={formStyles.actions}>
      <StockButton label={label} onPress={onSave} disabled={busy || disabled} primary />
      {onCancel ? (
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={onCancel}
          style={({ pressed }) => [formStyles.cancel, (pressed || busy) && styles.dim]}>
          <Text style={styles.body}>{cancelLabel ?? t("cancel")}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function StockButton({
  label,
  accessibilityLabel,
  onPress,
  disabled,
  primary,
  destructive,
  grow
}: {
  label: string;
  /** A fuller label for screen readers, such as "Edit Fermenter" for "Edit". */
  accessibilityLabel?: string;
  onPress: () => void;
  disabled?: boolean;
  primary?: boolean;
  destructive?: boolean;
  /** Fill half a row, so a group of actions lines up as a two-column grid. */
  grow?: boolean;
}) {
  const styles = useStockStyles();
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, grow && styles.grow, primary && styles.primary, (pressed || disabled) && styles.dim]}
    >
      <Text style={[styles.buttonText, primary && styles.primaryText, destructive && styles.error]}>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * One history entry as a compact row: what happened and the change on top,
 * then the details and any note. Rows share one card, so a list of 100 changes
 * stays readable.
 */
export function StockHistoryRow({ title, value, details, note, first = false }: {
  title: string;
  value?: string | null;
  details: readonly (string | null | undefined | false)[];
  note?: string | null;
  first?: boolean;
}) {
  const styles = useStockStyles();
  const detail = details.filter(Boolean).join(" · ");
  const largeText = useWindowDimensions().fontScale >= 1.35;
  return (
    <View accessible style={[styles.listRow, !first && styles.listDivider]}>
      <View style={[styles.listTop, largeText && { flexDirection: "column", alignItems: "flex-start", gap: 4 }]}>
        <Text style={[styles.body, styles.listTitle]}>{title}</Text>
        {value ? <Text style={[styles.body, styles.listValue]}>{value}</Text> : null}
      </View>
      {detail ? <Text style={[styles.body, styles.muted, styles.caption]}>{detail}</Text> : null}
      {note ? <Text style={[styles.body, styles.caption]}>{note}</Text> : null}
    </View>
  );
}

/** A tappable row inside a card list, such as a recipe to open. */
export function StockLinkRow({ label, detail, onPress, first = false, disabled = false, destructive = false, action = destructive, accessibilityLabel }: {
  label: string;
  detail?: string | null;
  onPress: () => void;
  first?: boolean;
  disabled?: boolean;
  /** Does something here rather than opening a page, so it has no arrow. */
  action?: boolean;
  /** An action such as archiving: red. */
  destructive?: boolean;
  accessibilityLabel?: string;
}) {
  const styles = useStockStyles();
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.listRow, styles.listTop, !first && styles.listDivider, (pressed || disabled) && styles.dim]}
    >
      <View style={styles.rowName}>
        <Text style={[styles.body, destructive && styles.error]}>{label}</Text>
        {detail ? <Text style={[styles.body, styles.muted, styles.caption]}>{detail}</Text> : null}
      </View>
      {action ? null : <Text importantForAccessibility="no" style={styles.arrow}>›</Text>}
    </Pressable>
  );
}

/** One choice in a list where only one can be picked, such as the brew a vessel holds. */
export function StockChoiceRow({ label, checked, onPress, first = false, disabled = false }: {
  label: string;
  checked: boolean;
  onPress: () => void;
  first?: boolean;
  disabled?: boolean;
}) {
  const { colors } = useThemeColors();
  const styles = useStockStyles();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.listRow, styles.listTop, !first && styles.listDivider, (pressed || disabled) && styles.dim]}
    >
      <Text style={[styles.body, styles.rowName, checked && { fontWeight: typography.weight.bold }]}>{label}</Text>
      <AppSymbol
        name={checked ? { ios: "checkmark.circle.fill", android: "radio_button_checked" } : { ios: "circle", android: "radio_button_unchecked" }}
        size={22}
        tintColor={checked ? colors.accent : colors.textMuted}
      />
    </Pressable>
  );
}

/** Rows that share one card, such as an item's less common actions. */
export function StockLinkGroup({ children }: { children: ReactNode }) {
  const styles = useStockStyles();
  return <View style={[styles.card, styles.linkGroup]}>{children}</View>;
}

/** The number a page is about, such as an item's quantity on hand. */
export function StockFigure({ value, label }: { value: string; label: string }) {
  const styles = useStockStyles();
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={[styles.body, styles.muted, styles.caption]}>{label}</Text>
      <Text style={styles.figure}>{value}</Text>
    </View>
  );
}

const formStyles = StyleSheet.create({
  form: { gap: spacing.lg },
  actions: { gap: spacing.xs },
  cancel: { alignItems: "center", justifyContent: "center", minHeight: 44 }
});

function createStyles(colors: typeof colorThemes.light) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.lg,
      borderWidth: 1,
      gap: spacing.sm,
      padding: spacing.lg
    },
    row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm },
    body: { color: colors.text, fontSize: typography.size.body },
    heading: { fontWeight: typography.weight.bold, fontSize: typography.size.action },
    muted: { color: colors.textMuted },
    error: { color: colors.error },
    input: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.lg,
      borderWidth: 1,
      color: colors.text,
      fontSize: typography.size.body,
      minHeight: 52,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm
    },
    inputMultiline: { minHeight: 88, paddingVertical: spacing.md, textAlignVertical: "top" },
    inputInvalid: { borderColor: colors.error, borderWidth: 2 },
    button: {
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.md,
      borderWidth: 1,
      minHeight: 44,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm
    },
    buttonText: { color: colors.text, fontSize: typography.size.body, fontWeight: typography.weight.bold, textAlign: "center" },
    primary: { backgroundColor: colors.accent, borderColor: colors.accent },
    primaryText: { color: colors.onAccent },
    dim: { opacity: 0.55 },
    caption: { fontSize: typography.size.caption },
    listRow: { gap: 2, minHeight: 48, justifyContent: "center", paddingVertical: spacing.sm },
    listDivider: { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
    listTop: { alignItems: "center", flexDirection: "row", gap: spacing.md },
    listTitle: { flex: 1 },
    listValue: { fontVariant: ["tabular-nums"], fontWeight: typography.weight.bold },
    rowName: { flex: 1 },
    arrow: { color: colors.textMuted, fontSize: typography.size.title - 4 },
    linkGroup: { gap: 0, paddingVertical: spacing.xs },
    figure: { color: colors.text, fontSize: typography.size.title, fontVariant: ["tabular-nums"], fontWeight: typography.weight.bold },
    grow: { flexGrow: 1, width: "45%" }
  });
}
