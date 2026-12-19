import { StyleSheet } from "react-native";

import {
  colorThemes,
  radii,
  spacing,
  typography
} from "@meadtools/design-tokens";

/** Styles shared by the sign-in and sign-up screens. */
export function createAuthStyles(colors: typeof colorThemes.light) {
  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background
    },
    content: {
      flexGrow: 1,
      overflow: "hidden",
      alignItems: "center",
      justifyContent: "center",
      padding: spacing.xl
    },
    glow: {
      position: "absolute",
      width: 360,
      height: 360,
      borderRadius: 180,
      backgroundColor: colors.accent,
      opacity: 0.1
    },
    form: {
      width: "100%",
      gap: spacing.lg
    },
    mark: {
      width: 140,
      height: 120,
      alignSelf: "center"
    },
    heading: {
      color: colors.text,
      fontSize: typography.size.title,
      fontWeight: typography.weight.bold,
      textAlign: "center"
    },
    input: {
      minHeight: 52,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radii.lg,
      backgroundColor: colors.surface,
      color: colors.text,
      fontSize: typography.size.body,
      paddingHorizontal: spacing.lg
    },
    error: {
      color: colors.error,
      fontSize: typography.size.caption
    },
    button: {
      minHeight: 52,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radii.lg,
      backgroundColor: colors.accent,
      paddingHorizontal: 20
    },
    secondaryButton: {
      minHeight: 52,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
      borderColor: colors.text,
      borderRadius: radii.lg,
      paddingHorizontal: 20
    },
    secondaryButtonText: {
      color: colors.text,
      fontSize: typography.size.action,
      fontWeight: typography.weight.bold
    },
    hint: {
      color: colors.textMuted,
      fontSize: typography.size.caption
    },
    notice: {
      gap: spacing.sm
    },
    buttonDisabled: {
      opacity: 0.45
    },
    buttonPressed: {
      opacity: 0.8
    },
    buttonText: {
      color: colors.onAccent,
      fontSize: typography.size.action,
      fontWeight: typography.weight.bold
    },
    links: {
      alignItems: "center",
      gap: spacing.md,
      paddingTop: spacing.sm
    },
    link: {
      color: colors.text,
      fontSize: typography.size.body,
      textAlign: "center",
      textDecorationLine: "underline"
    },
    dividerLabel: {
      color: colors.textMuted,
      fontSize: typography.size.caption,
      textAlign: "center"
    }
  });
}
