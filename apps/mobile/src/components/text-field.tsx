import type { Ref } from "react";
import { StyleSheet, TextInput, type TextInputProps } from "react-native";

import {
  colorThemes,
  radii,
  spacing,
  typography
} from "@meadtools/design-tokens";

import { useFormField } from "@/components/form-fields";
import { useThemeColors } from "@/hooks/useThemeColors";

/** The app's text field: names, notes, searches and plain numbers. */
export function TextField({
  invalid = false,
  ref,
  style,
  ...props
}: TextInputProps & {
  ref?: Ref<TextInput>;
  /** Marks the field the save stopped at. */
  invalid?: boolean;
}) {
  const { colors } = useThemeColors();
  const styles = createStyles(colors);
  const input = useFormField(invalid, ref);
  return (
    <TextInput
      placeholderTextColor={colors.placeholder}
      {...props}
      ref={input}
      style={[
        styles.input,
        props.multiline && styles.multiline,
        invalid && styles.invalid,
        style
      ]}
    />
  );
}

function createStyles(colors: typeof colorThemes.light) {
  return StyleSheet.create({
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
    multiline: {
      minHeight: 88,
      paddingVertical: spacing.md,
      textAlignVertical: "top"
    },
    invalid: { borderColor: colors.error, borderWidth: 2 }
  });
}
