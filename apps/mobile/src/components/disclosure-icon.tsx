import { AppSymbol } from "@/components/app-symbol";
import { useThemeColors } from "@/hooks/useThemeColors";

/**
 * The arrow on a row or button that opens and closes something below it.
 * Drawn as an icon because the ▾ and ▸ characters render only a few points
 * wide on Android. The control itself carries the expanded state for screen
 * readers, so the arrow is hidden from them.
 */
export function DisclosureIcon({
  open = false,
  size = 22
}: {
  open?: boolean;
  size?: number;
}) {
  const { colors } = useThemeColors();
  return (
    <AppSymbol
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      name={
        open
          ? { ios: "chevron.up", android: "expand_less" }
          : { ios: "chevron.down", android: "expand_more" }
      }
      size={process.env.EXPO_OS === "ios" ? size * 0.7 : size}
      tintColor={colors.textMuted}
    />
  );
}
