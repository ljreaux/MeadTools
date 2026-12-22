import type { SymbolViewProps } from "expo-symbols";
import { AppSymbol } from "@/components/app-symbol";
import { useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useTranslation } from "react-i18next";

import { colorThemes, radii, spacing, typography } from "@meadtools/design-tokens";

import { DisclosureIcon } from "@/components/disclosure-icon";
import { Pressable } from "@/components/pressable";
import { useThemeColors } from "@/hooks/useThemeColors";

type SymbolName = SymbolViewProps["name"];

/** A 44 pt icon button for the brew header, labeled for screen readers. */
export function BrewIconButton({ icon, label, onPress }: { icon: SymbolName; label: string; onPress: () => void }) {
  const { colors } = useThemeColors();
  const styles = createStyles(colors);
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      hitSlop={4}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
    >
      <AppSymbol name={icon} size={22} tintColor={colors.text} />
    </Pressable>
  );
}

/** One of the brew's main actions, in a row of equal-width buttons. */
export function BrewAction({ label, onPress, primary }: { label: string; onPress: () => void; primary?: boolean }) {
  const { colors } = useThemeColors();
  const styles = createStyles(colors);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.action, primary && styles.actionPrimary, pressed && styles.pressed]}
    >
      <Text style={[styles.actionText, primary && styles.actionPrimaryText]}>{label}</Text>
    </Pressable>
  );
}

/** A smaller, secondary action with an icon, such as hydrometer readings. */
export function BrewQuickAction({ icon, label, onPress }: { icon: SymbolName; label: string; onPress: () => void }) {
  const { colors } = useThemeColors();
  const styles = createStyles(colors);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.quick, pressed && styles.pressed]}
    >
      <AppSymbol name={icon} size={18} tintColor={colors.text} />
      <Text style={styles.quickText}>{label}</Text>
    </Pressable>
  );
}

export function BrewActionRow({ children }: { children: React.ReactNode }) {
  const { colors } = useThemeColors();
  return <View style={createStyles(colors).row}>{children}</View>;
}

/** The stage's open warnings as one row that opens into the list. */
export function BrewWarnings({ warnings }: { warnings: string[] }) {
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const styles = createStyles(colors);
  const [open, setOpen] = useState(false);
  if (warnings.length === 0) return null;
  return (
    <View style={styles.warnings}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={({ pressed }) => [styles.warningsHeader, pressed && styles.pressed]}
      >
        <AppSymbol
          name={{ ios: "exclamationmark.triangle", android: "warning" }}
          size={18}
          tintColor={colors.warning}
        />
        <Text style={styles.warningsTitle}>{`${t("brews.warnings")} · ${warnings.length}`}</Text>
        <DisclosureIcon open={open} />
      </Pressable>
      {open
        ? warnings.map((warning) => (
            <View key={warning} style={styles.warningRow}>
              <Text style={styles.warningBullet}>•</Text>
              <Text style={styles.warningText}>{warning}</Text>
            </View>
          ))
        : null}
    </View>
  );
}

/**
 * Reminders that went off and still need attention, as one row that opens
 * into them; closed by default so it doesn't crowd the brew.
 */
export function BrewPassedReminders({ count, children }: { count: number; children: React.ReactNode }) {
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const styles = createStyles(colors);
  const [open, setOpen] = useState(false);
  if (count === 0) return null;
  return (
    <View style={[styles.warnings, styles.passed]}>
      <Pressable
        accessibilityHint={t("mobileReminders.passedHint")}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={({ pressed }) => [styles.warningsHeader, pressed && styles.pressed]}
      >
        <AppSymbol name={{ ios: "bell.badge", android: "notifications_active" }} size={18} tintColor={colors.accent} />
        <Text style={styles.warningsTitle}>{t("mobileReminders.passed", { count })}</Text>
        <DisclosureIcon open={open} />
      </Pressable>
      {open ? <View style={styles.passedList}>{children}</View> : null}
    </View>
  );
}

/** A public brew's tabs; the brewer's own brew starts with its stage. */
export const PUBLIC_BREW_TABS = ["timeline", "charts", "photos", "details"] as const;
export const BREW_TABS = ["stage", ...PUBLIC_BREW_TABS] as const;
export type BrewTab = (typeof BREW_TABS)[number];
export type PublicBrewTab = (typeof PUBLIC_BREW_TABS)[number];

/** Tabs for the brew's stage, history and details; `tabs` leaves some out. */
export function BrewTabs<T extends BrewTab>({ tabs, value, onChange }: { tabs: readonly T[]; value: T; onChange: (tab: T) => void }) {
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const styles = createStyles(colors);
  // Large text takes two rows, so the labels stay whole.
  const wrap = useWindowDimensions().fontScale >= 1.35;
  return (
    <View accessibilityLabel={t("mobileBrews.tabs.label")} accessibilityRole="tablist" style={[styles.tabs, wrap && styles.tabsWrap]}>
      {tabs.map((tab) => {
        const selected = tab === value;
        return (
          <Pressable
            key={tab}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(tab)}
            style={[styles.tab, wrap && styles.tabWrap, selected && styles.tabSelected]}
          >
            <Text
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              numberOfLines={1}
              style={[styles.tabText, selected && styles.tabTextSelected]}
            >
              {t(`mobileBrews.tabs.${tab}`)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function createStyles(colors: typeof colorThemes.light) {
  return StyleSheet.create({
    iconButton: {
      alignItems: "center",
      borderColor: colors.border,
      borderRadius: radii.md,
      borderWidth: 1,
      height: 44,
      justifyContent: "center",
      width: 44
    },
    row: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
    action: {
      alignItems: "center",
      borderColor: colors.accent,
      borderRadius: radii.md,
      borderWidth: 1,
      flexGrow: 1,
      justifyContent: "center",
      minHeight: 48,
      paddingHorizontal: spacing.md,
      // A percentage width, not flexBasis: Yoga keeps a flexBasis it has
      // computed once, so it would not follow the window when it resizes.
      width: "40%"
    },
    actionPrimary: { backgroundColor: colors.accent },
    actionText: { color: colors.text, fontSize: typography.size.body, fontWeight: typography.weight.bold, textAlign: "center" },
    actionPrimaryText: { color: colors.onAccent },
    quick: {
      alignItems: "center",
      borderColor: colors.border,
      borderRadius: radii.md,
      borderWidth: 1,
      flexDirection: "row",
      flexGrow: 1,
      gap: spacing.sm,
      justifyContent: "center",
      minHeight: 44,
      paddingHorizontal: spacing.md,
      width: "40%"
    },
    quickText: { color: colors.text, flexShrink: 1, fontSize: typography.size.caption, fontWeight: typography.weight.bold },
    warnings: {
      backgroundColor: colors.surface,
      borderColor: colors.warning,
      borderRadius: radii.md,
      borderWidth: 1,
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingBottom: spacing.xs
    },
    passed: { borderColor: colors.accent },
    passedList: { gap: spacing.md, paddingBottom: spacing.md },
    warningsHeader: { alignItems: "center", flexDirection: "row", gap: spacing.sm, minHeight: 44 },
    warningsTitle: { color: colors.text, flex: 1, fontSize: typography.size.body, fontWeight: typography.weight.bold },
    warningRow: { flexDirection: "row", gap: spacing.sm, paddingBottom: spacing.sm },
    warningBullet: { color: colors.warning, fontSize: typography.size.body, fontWeight: typography.weight.bold },
    warningText: { color: colors.text, flex: 1, fontSize: typography.size.body },
    tabs: {
      borderColor: colors.border,
      borderRadius: radii.md,
      borderWidth: 1,
      flexDirection: "row",
      overflow: "hidden"
    },
    tab: { alignItems: "center", backgroundColor: colors.surface, flex: 1, justifyContent: "center", minHeight: 44, paddingHorizontal: spacing.xs },
    tabsWrap: { flexWrap: "wrap" },
    // A percentage width, as for the actions above.
    tabWrap: { flex: undefined, flexGrow: 1, width: "33%" },
    tabSelected: { backgroundColor: colors.accent },
    tabText: { color: colors.text, fontSize: typography.size.caption, fontWeight: typography.weight.bold },
    tabTextSelected: { color: colors.onAccent },
    pressed: { opacity: 0.6 }
  });
}
