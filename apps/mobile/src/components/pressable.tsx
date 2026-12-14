import { useState, type Ref } from "react";
import { Platform, Pressable as NativePressable, type PressableProps, type View } from "react-native";

import { useThemeColors } from "@/hooks/useThemeColors";

/**
 * React Native's Pressable, with a focus ring on Android while a hardware
 * keyboard has moved focus to it; Android's own highlight is a faint tint.
 * Touch never focuses a pressable, so touch use looks the same. iOS
 * doesn't move keyboard focus to pressables.
 */
export function Pressable({ onBlur, onFocus, style, ...props }: PressableProps & { ref?: Ref<View> }) {
  const { colors } = useThemeColors();
  const [focused, setFocused] = useState(false);
  if (Platform.OS !== "android") return <NativePressable onBlur={onBlur} onFocus={onFocus} style={style} {...props} />;
  return (
    <NativePressable
      {...props}
      onBlur={(event) => {
        setFocused(false);
        onBlur?.(event);
      }}
      onFocus={(event) => {
        setFocused(true);
        onFocus?.(event);
      }}
      style={(state) => [
        typeof style === "function" ? style(state) : style,
        focused && { outlineColor: colors.text, outlineOffset: 2, outlineStyle: "solid", outlineWidth: 2 }
      ]}
    />
  );
}
