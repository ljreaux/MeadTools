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

import {
  colorThemes,
  radii,
  spacing,
  typography
} from "@meadtools/design-tokens";

import { DisclosureIcon } from "@/components/disclosure-icon";
import { Pressable } from "@/components/pressable";
import { useThemeColors } from "@/hooks/useThemeColors";
import { useContentWidth } from "@/layout/use-content-width";

/** Past this many, iOS's action sheet fills the screen, so the app's own sheet opens instead. */
const ACTION_SHEET_MAX = 10;
const ITEM_HEIGHT = 52;

type Colors = typeof colorThemes.light;

export type LineMenuAction = {
  label: string;
  onPress: () => void;
  destructive?: boolean;
  /** The current choice, such as the selected unit. */
  selected?: boolean;
};

/**
 * A button that opens a list of choices: a native action sheet for a short list
 * on iOS, and a bottom sheet for a long one and on Android. `trigger` draws the button's contents.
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
    if (process.env.EXPO_OS !== "ios" || actions.length > ACTION_SHEET_MAX) {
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
        <Modal
          animationType="fade"
          onRequestClose={() => setOpen(false)}
          statusBarTranslucent
          supportedOrientations={[
            "portrait",
            "portrait-upside-down",
            "landscape"
          ]}
          transparent
          visible
        >
          <View style={styles.overlay}>
            {/* Behind the sheet, not around it: VoiceOver reads a button's contents as one item. */}
            <Pressable
              accessibilityLabel={t("cancel")}
              accessibilityRole="button"
              onPress={() => setOpen(false)}
              style={[StyleSheet.absoluteFill, styles.backdrop]}
            />
            <View
              style={[
                styles.sheet,
                widthStyle,
                { paddingBottom: insets.bottom + spacing.sm }
              ]}
            >
              <Text numberOfLines={1} style={styles.title}>
                {title}
              </Text>
              <ScrollView
                // Opens at the current choice, with a couple of others above it.
                contentOffset={{
                  x: 0,
                  y:
                    Math.max(
                      0,
                      actions.findIndex((action) => action.selected) - 2
                    ) * ITEM_HEIGHT
                }}
                style={{ maxHeight: 420 }}
              >
                {actions.map((action, index) => (
                  <Pressable
                    // The check mark is drawn only; the selected state says it.
                    accessibilityLabel={action.label}
                    accessibilityRole="button"
                    accessibilityState={{ selected: action.selected }}
                    key={`${index}-${action.label}`}
                    onPress={() => {
                      setOpen(false);
                      action.onPress();
                    }}
                    style={({ pressed }) => [
                      styles.item,
                      pressed && styles.itemPressed
                    ]}
                  >
                    <Text
                      style={[
                        styles.itemText,
                        action.destructive && styles.destructive,
                        action.selected && styles.selected
                      ]}
                    >
                      {action.selected ? `✓ ${action.label}` : action.label}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          </View>
        </Modal>
      ) : null}
    </>
  );
}

/**
 * The ⋮ button on a list line, opening its actions (move, remove), in place
 * of the web's drag handles and trash button.
 */
export function LineMenuButton({
  name,
  actions,
  disabled = false
}: {
  name: string;
  actions: readonly LineMenuAction[];
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const styles = createStyles(colors);
  return (
    <MenuSheet
      accessibilityLabel={t("mobileRecipes.builder.lineMenu", { name })}
      actions={actions}
      disabled={disabled}
      style={[styles.button, disabled && styles.pressed]}
      title={name}
      trigger={
        <AppSymbol
          name={{ ios: "ellipsis", android: "more_vert" }}
          size={20}
          tintColor={colors.text}
        />
      }
    />
  );
}

/** A bordered button that opens a list, such as "Manage ▾" or a list's filter. */
export function MenuButton({
  title,
  label,
  actions,
  accessibilityLabel,
  disabled,
  wide = false
}: {
  title: string;
  label: string;
  actions: readonly LineMenuAction[];
  accessibilityLabel?: string;
  disabled?: boolean;
  /** Fills the row, like the buttons above and below it. */
  wide?: boolean;
}) {
  const { colors } = useThemeColors();
  const styles = createStyles(colors);
  return (
    <MenuSheet
      accessibilityLabel={accessibilityLabel ?? label}
      actions={actions}
      disabled={disabled}
      style={[
        styles.unit,
        styles.menuButton,
        wide && styles.menuWide,
        disabled && styles.pressed
      ]}
      title={title}
      trigger={
        <>
          <Text style={[styles.unitText, styles.menuText]}>{label}</Text>
          <DisclosureIcon size={18} />
        </>
      }
    />
  );
}

/** One choice from a longer list, such as a list's filter: the button shows the current one. */
export function ChoiceMenu<T extends string>({
  label,
  options,
  value,
  onChange,
  optionLabel,
  placeholder = "—",
  showLabel = false,
  disabled
}: {
  /** Names the choice for screen readers and titles the list. */
  label: string;
  options: readonly T[];
  value: T | null;
  onChange: (next: T) => void;
  optionLabel: (option: T) => string;
  /** Shown while nothing is chosen. */
  placeholder?: string;
  /** Also shows the name on the button, when the choice alone is unclear. */
  showLabel?: boolean;
  disabled?: boolean;
}) {
  const shown = value === null ? placeholder : optionLabel(value);
  return (
    <MenuButton
      accessibilityLabel={`${label}, ${shown}`}
      actions={options.map((option) => ({
        label: optionLabel(option),
        selected: option === value,
        onPress: () => onChange(option)
      }))}
      disabled={disabled}
      label={showLabel ? `${label}: ${shown}` : shown}
      title={label}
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
          <Text numberOfLines={1} style={styles.unitText}>
            {shown}
          </Text>
          <DisclosureIcon size={18} />
        </>
      }
    />
  );
}

function createStyles(colors: Colors) {
  return StyleSheet.create({
    button: {
      alignItems: "center",
      height: 44,
      justifyContent: "center",
      width: 44
    },
    pressed: { opacity: 0.5 },
    overlay: { flex: 1, justifyContent: "flex-end" },
    backdrop: { backgroundColor: "rgba(0, 0, 0, 0.4)" },
    sheet: {
      // The raised surface is close to the text color in dark mode, so the sheet uses the cards' color with an edge.
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderTopWidth: 1,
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
    item: {
      justifyContent: "center",
      minHeight: ITEM_HEIGHT,
      paddingHorizontal: spacing.xl
    },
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
    menuButton: {
      alignSelf: "flex-start",
      backgroundColor: colors.surface,
      maxWidth: "100%",
      paddingHorizontal: spacing.md
    },
    menuWide: { alignSelf: "stretch" },
    menuText: { flexShrink: 1 },
    unitText: {
      color: colors.text,
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold
    }
  });
}
