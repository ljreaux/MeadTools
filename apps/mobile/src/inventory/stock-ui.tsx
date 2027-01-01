import type { ReactNode } from "react";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";

import {
  colorThemes,
  radii,
  spacing,
  typography
} from "@meadtools/design-tokens";

import { AppSymbol } from "@/components/app-symbol";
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

/**
 * One history entry as a compact row: what happened and the change on top,
 * then the details and any note. Rows share one card, so a list of 100 changes
 * stays readable.
 */
export function StockHistoryRow({
  title,
  value,
  details,
  note,
  first = false
}: {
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
      <View
        style={[
          styles.listTop,
          largeText && {
            flexDirection: "column",
            alignItems: "flex-start",
            gap: 4
          }
        ]}
      >
        <Text style={[styles.body, styles.listTitle]}>{title}</Text>
        {value ? (
          <Text style={[styles.body, styles.listValue]}>{value}</Text>
        ) : null}
      </View>
      {detail ? (
        <Text style={[styles.body, styles.muted, styles.caption]}>
          {detail}
        </Text>
      ) : null}
      {note ? <Text style={[styles.body, styles.caption]}>{note}</Text> : null}
    </View>
  );
}

/** A tappable row inside a card list, such as a recipe to open. */
export function StockLinkRow({
  label,
  detail,
  onPress,
  first = false,
  disabled = false,
  destructive = false,
  action = destructive,
  accessibilityLabel
}: {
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
      style={({ pressed }) => [
        styles.listRow,
        styles.listTop,
        !first && styles.listDivider,
        (pressed || disabled) && styles.dim
      ]}
    >
      <View style={styles.rowName}>
        <Text style={[styles.body, destructive && styles.error]}>{label}</Text>
        {detail ? (
          <Text style={[styles.body, styles.muted, styles.caption]}>
            {detail}
          </Text>
        ) : null}
      </View>
      {action ? null : (
        <Text importantForAccessibility="no" style={styles.arrow}>
          ›
        </Text>
      )}
    </Pressable>
  );
}

/** One choice in a list where only one can be picked, such as the brew a vessel holds. */
export function StockChoiceRow({
  label,
  checked,
  onPress,
  first = false,
  disabled = false
}: {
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
      style={({ pressed }) => [
        styles.listRow,
        styles.listTop,
        !first && styles.listDivider,
        (pressed || disabled) && styles.dim
      ]}
    >
      <Text
        style={[
          styles.body,
          styles.rowName,
          checked && { fontWeight: typography.weight.bold }
        ]}
      >
        {label}
      </Text>
      <AppSymbol
        name={
          checked
            ? { ios: "checkmark.circle.fill", android: "radio_button_checked" }
            : { ios: "circle", android: "radio_button_unchecked" }
        }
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
export function StockFigure({
  value,
  label
}: {
  value: string;
  label: string;
}) {
  const styles = useStockStyles();
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={[styles.body, styles.muted, styles.caption]}>{label}</Text>
      <Text style={styles.figure}>{value}</Text>
    </View>
  );
}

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
    row: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: spacing.sm
    },
    body: { color: colors.text, fontSize: typography.size.body },
    heading: {
      fontWeight: typography.weight.bold,
      fontSize: typography.size.action
    },
    muted: { color: colors.textMuted },
    error: { color: colors.error },
    dim: { opacity: 0.55 },
    caption: { fontSize: typography.size.caption },
    listRow: {
      gap: 2,
      minHeight: 48,
      justifyContent: "center",
      paddingVertical: spacing.sm
    },
    listDivider: {
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth
    },
    listTop: { alignItems: "center", flexDirection: "row", gap: spacing.md },
    listTitle: { flex: 1 },
    listValue: {
      fontVariant: ["tabular-nums"],
      fontWeight: typography.weight.bold
    },
    rowName: { flex: 1 },
    arrow: { color: colors.textMuted, fontSize: typography.size.title - 4 },
    linkGroup: { gap: 0, paddingVertical: spacing.xs },
    figure: {
      color: colors.text,
      fontSize: typography.size.title,
      fontVariant: ["tabular-nums"],
      fontWeight: typography.weight.bold
    }
  });
}
