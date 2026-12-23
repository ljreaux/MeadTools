import {
  ActivityIndicator,
  StyleSheet,
  Text,
  useWindowDimensions,
  type AccessibilityRole
} from "react-native";

import {
  colorThemes,
  radii,
  spacing,
  typography
} from "@meadtools/design-tokens";

import { Pressable } from "@/components/pressable";
import { useThemeColors } from "@/hooks/useThemeColors";

/** From this text scale, paired buttons each take a row, so labels wrap between words. */
const STACK_TEXT_SCALE = 1.35;

/** The app's text button. A screen has one `primary` button: its next step. */
export function Button({
  label,
  accessibilityLabel,
  accessibilityHint,
  accessibilityRole = "button",
  onPress,
  disabled = false,
  busy = false,
  primary = false,
  destructive = false,
  plain = false,
  grow = false,
  small = false,
  expanded
}: {
  label: string;
  /** A fuller label for screen readers, such as "Edit Fermenter" for "Edit". */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  /** "link" for a button that opens another page or site. */
  accessibilityRole?: Extract<AccessibilityRole, "button" | "link">;
  onPress: () => void;
  disabled?: boolean;
  /** Its action is running: shows a spinner and ignores taps. */
  busy?: boolean;
  primary?: boolean;
  destructive?: boolean;
  /** No border, for a form's Cancel. */
  plain?: boolean;
  /**
   * In a row of actions, fill half of it, so the group lines up as a two-column
   * grid, or all of it ("full").
   */
  grow?: boolean | "full";
  /** For the end of a list row. */
  small?: boolean;
  /** For a button that shows or hides a section. */
  expanded?: boolean;
}) {
  const { colors } = useThemeColors();
  const styles = createStyles(colors);
  const { fontScale } = useWindowDimensions();
  const inactive = disabled || busy;
  const textColor = primary
    ? colors.onAccent
    : destructive
      ? colors.error
      : colors.text;
  return (
    <Pressable
      accessibilityHint={accessibilityHint}
      // Always set: on Android a button without one keeps "busy" as its
      // description after `busy` turns false.
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole={accessibilityRole}
      accessibilityState={{ disabled: inactive, busy, expanded }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        small && styles.small,
        grow && styles.grow,
        (grow === "full" || (grow && fontScale >= STACK_TEXT_SCALE)) &&
          styles.growFull,
        primary && styles.primary,
        plain && styles.plain,
        (pressed || inactive) && styles.dim
      ]}
    >
      {busy ? <ActivityIndicator color={textColor} /> : null}
      <Text
        style={[
          styles.text,
          small && styles.smallText,
          plain && styles.plainText,
          { color: textColor }
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function createStyles(colors: typeof colorThemes.light) {
  return StyleSheet.create({
    button: {
      alignItems: "center",
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.md,
      borderWidth: 1,
      flexDirection: "row",
      gap: spacing.sm,
      justifyContent: "center",
      minHeight: 44,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm
    },
    small: { minWidth: 64 },
    grow: { flexGrow: 1, width: "45%" },
    growFull: { width: "100%" },
    primary: { backgroundColor: colors.accent, borderColor: colors.accent },
    plain: { backgroundColor: "transparent", borderColor: "transparent" },
    dim: { opacity: 0.5 },
    // Shrinks, so a long label wraps instead of running past the border.
    text: {
      flexShrink: 1,
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold,
      textAlign: "center"
    },
    smallText: { fontSize: typography.size.caption },
    plainText: { fontWeight: typography.weight.regular }
  });
}
