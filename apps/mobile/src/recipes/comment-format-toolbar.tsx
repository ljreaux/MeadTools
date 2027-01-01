import type { SymbolViewProps } from "expo-symbols";
import { AppSymbol } from "@/components/app-symbol";
import { StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";

import { radii, spacing } from "@meadtools/design-tokens";

import { Pressable } from "@/components/pressable";
import { useThemeColors } from "@/hooks/useThemeColors";

import { COMMENT_FORMATS, type CommentFormat, type FormatPlaceholders } from "./comment-format";

const ICONS: Record<CommentFormat, SymbolViewProps["name"]> = {
  bold: { ios: "bold", android: "format_bold" },
  italic: { ios: "italic", android: "format_italic" },
  quote: { ios: "text.quote", android: "format_quote" },
  numberedList: { ios: "list.number", android: "format_list_numbered" },
  bulletedList: { ios: "list.bullet", android: "format_list_bulleted" },
  link: { ios: "link", android: "link" },
  code: { ios: "chevron.left.forwardslash.chevron.right", android: "code" },
  spoiler: { ios: "eye.slash", android: "visibility_off" }
};

/** The web comment box's formatting buttons, in the same order. */
export function CommentFormatToolbar({
  disabled,
  onFormat
}: {
  disabled: boolean;
  onFormat: (format: CommentFormat) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const labels: Record<CommentFormat, string> = {
    bold: t("mobileCommunity.comments.format.bold"),
    italic: t("mobileCommunity.comments.format.italic"),
    quote: t("mobileCommunity.comments.format.quote"),
    numberedList: t("mobileCommunity.comments.format.numberedList"),
    bulletedList: t("mobileCommunity.comments.format.bulletedList"),
    link: t("mobileCommunity.comments.format.link"),
    code: t("mobileCommunity.comments.format.code"),
    spoiler: t("mobileCommunity.comments.format.spoiler")
  };

  return (
    <View accessibilityLabel={t("mobileCommunity.comments.formatting")} accessibilityRole="toolbar" style={styles.row}>
      {COMMENT_FORMATS.map((format) => (
        <Pressable
          accessibilityLabel={labels[format]}
          accessibilityRole="button"
          accessibilityState={{ disabled }}
          disabled={disabled}
          key={format}
          onPress={() => onFormat(format)}
          style={({ pressed }) => [
            styles.button,
            { borderColor: colors.border },
            pressed && { backgroundColor: colors.background },
            disabled && styles.disabled
          ]}
        >
          <AppSymbol name={ICONS[format]} size={20} tintColor={colors.text} />
        </Pressable>
      ))}
    </View>
  );
}

export function useFormatPlaceholders(): FormatPlaceholders {
  const { t } = useTranslation();
  return {
    text: t("mobileCommunity.comments.formatPlaceholder.text"),
    code: t("mobileCommunity.comments.formatPlaceholder.code"),
    linkText: t("mobileCommunity.comments.formatPlaceholder.linkText"),
    item: t("mobileCommunity.comments.formatPlaceholder.item"),
    quote: t("mobileCommunity.comments.formatPlaceholder.quote"),
    spoiler: t("mobileCommunity.comments.formatPlaceholder.spoiler")
  };
}

const styles = StyleSheet.create({
  // All eight share the row, even in a nested reply.
  row: { flexDirection: "row", gap: spacing.xs },
  button: {
    alignItems: "center",
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    flex: 1,
    height: 44,
    justifyContent: "center"
  },
  disabled: { opacity: 0.5 }
});
