import { AppSymbol } from "@/components/app-symbol";
import { useState, type ReactNode } from "react";
import {
  ActionSheetIOS,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

import { colorThemes, radii, spacing, typography } from "@meadtools/design-tokens";

import { Pressable } from "@/components/pressable";
import { useThemeColors } from "@/hooks/useThemeColors";
import { useContentWidth } from "@/layout/use-content-width";

type Colors = typeof colorThemes.light;

export type LineMenuAction = {
  label: string;
  onPress: () => void;
  destructive?: boolean;
  /** The current choice, such as the selected unit. */
  selected?: boolean;
};

/**
 * A button that opens a short list of choices: a native action sheet on iOS
 * and a bottom sheet on Android. `trigger` draws the button's contents.
 */
export function MenuSheet({
  title,
  actions,
  accessibilityLabel,
  trigger,
  style,
  disabled = false
}: {
  title: string;
  actions: readonly LineMenuAction[];
  accessibilityLabel: string;
  trigger: ReactNode;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
}) {
  const widthStyle = useContentWidth();
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const styles = createStyles(colors);
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);

  const show = () => {
    if (process.env.EXPO_OS !== "ios") {
      setOpen(true);
      return;
    }
    const destructive = actions.findIndex((action) => action.destructive);
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title,
        options: [...actions.map((action) => action.label), t("cancel")],
        cancelButtonIndex: actions.length,
        destructiveButtonIndex: destructive === -1 ? undefined : destructive
      },
      (index) => actions[index]?.onPress()
    );
  };

  return (
    <>
      <Pressable
        accessibilityLabel={accessibilityLabel}
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        disabled={disabled}
        hitSlop={4}
        onPress={show}
        style={({ pressed }) => [style, pressed && styles.pressed]}
      >
        {trigger}
      </Pressable>
      {open ? (
        <Modal animationType="fade" onRequestClose={() => setOpen(false)} statusBarTranslucent transparent visible>
          <Pressable accessibilityLabel={t("cancel")} onPress={() => setOpen(false)} style={styles.backdrop}>
            <View style={[styles.sheet, widthStyle, { paddingBottom: insets.bottom + spacing.sm }]}>
              <Text numberOfLines={1} style={styles.title}>{title}</Text>
              <ScrollView style={{ maxHeight: 420 }}>
                {actions.map((action) => (
                  <Pressable
                    // The check mark is drawn only; the selected state says it.
                    accessibilityLabel={action.label}
                    accessibilityRole="button"
                    accessibilityState={{ selected: action.selected }}
                    key={action.label}
                    onPress={() => {
                      setOpen(false);
                      action.onPress();
                    }}
                    style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
                  >
                    <Text style={[styles.itemText, action.destructive && styles.destructive, action.selected && styles.selected]}>
                      {action.selected ? `✓ ${action.label}` : action.label}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          </Pressable>
        </Modal>
      ) : null}
    </>
  );
}

/**
 * The ⋮ button on a list line, opening its actions (move, remove), in place
 * of the web's drag handles and trash button.
 */
export function LineMenuButton({ name, actions }: { name: string; actions: readonly LineMenuAction[] }) {
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const styles = createStyles(colors);
  return (
    <MenuSheet
      accessibilityLabel={t("mobileRecipes.builder.lineMenu", { name })}
      actions={actions}
      style={styles.button}
      title={name}
      trigger={<AppSymbol name={{ ios: "ellipsis", android: "more_vert" }} size={20} tintColor={colors.text} />}
    />
  );
}

/**
 * The unit beside an amount ("lb ▾"), opening the list of units, in place of
 * a row of unit chips.
 */
export function UnitPicker<T extends string>({
  label,
  options,
  value,
  onChange,
  optionLabel
}: {
  /** Names the field for screen readers and titles the list, such as "Weight unit". */
  label: string;
  options: readonly T[];
  value: T | null;
  onChange: (next: T) => void;
  optionLabel: (option: T) => string;
}) {
  const { colors } = useThemeColors();
  const styles = createStyles(colors);
  const shown = value === null ? "—" : optionLabel(value);
  return (
    <MenuSheet
      accessibilityLabel={`${label}, ${shown}`}
      actions={options.map((option) => ({
        label: optionLabel(option),
        selected: option === value,
        onPress: () => onChange(option)
      }))}
      style={styles.unit}
      title={label}
      trigger={
        <>
          <Text numberOfLines={1} style={styles.unitText}>{shown}</Text>
          <Text importantForAccessibility="no" style={styles.unitChevron}>▾</Text>
        </>
      }
    />
  );
}

function createStyles(colors: Colors) {
  return StyleSheet.create({
    button: { alignItems: "center", height: 44, justifyContent: "center", width: 44 },
    pressed: { opacity: 0.5 },
    backdrop: { backgroundColor: "rgba(0, 0, 0, 0.4)", flex: 1, justifyContent: "flex-end" },
    sheet: {
      backgroundColor: colors.surfaceRaised,
      borderTopLeftRadius: radii.lg * 2,
      borderTopRightRadius: radii.lg * 2,
      paddingTop: spacing.md
    },
    title: {
      color: colors.textMuted,
      fontSize: typography.size.caption,
      paddingBottom: spacing.sm,
      paddingHorizontal: spacing.xl
    },
    item: { justifyContent: "center", minHeight: 52, paddingHorizontal: spacing.xl },
    itemPressed: { backgroundColor: "rgba(127, 127, 127, 0.2)" },
    itemText: { color: colors.text, fontSize: typography.size.body },
    destructive: { color: colors.error },
    selected: { fontWeight: typography.weight.bold },
    unit: {
      alignItems: "center",
      borderColor: colors.border,
      borderRadius: radii.md,
      borderWidth: 1,
      flexDirection: "row",
      gap: 2,
      justifyContent: "center",
      minHeight: 44,
      minWidth: 64,
      paddingHorizontal: spacing.sm
    },
    unitText: { color: colors.text, fontSize: typography.size.body, fontWeight: typography.weight.bold },
    unitChevron: { color: colors.textMuted, fontSize: typography.size.caption }
  });
}
