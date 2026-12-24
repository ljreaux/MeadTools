import { Text } from "react-native";

import { Pressable } from "@/components/pressable";
import { useThemeColors } from "@/hooks/useThemeColors";

/** Header text grows only this far, so it still fits beside the title. */
const HEADER_TEXT_MAX_SCALE = 1.5;

/** A text button in a screen's header, such as Cancel or Done. */
export function HeaderButton({
  label,
  onPress
}: {
  label: string;
  onPress: () => void;
}) {
  const { colors } = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={8}
      onPress={onPress}
      style={{ justifyContent: "center", minHeight: 44, paddingHorizontal: 8 }}
    >
      <Text
        maxFontSizeMultiplier={HEADER_TEXT_MAX_SCALE}
        style={{ color: colors.text, fontSize: 17 }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
