import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useWindowDimensions } from "react-native";

/**
 * `SymbolView` that keeps its icon whole when the system text size changes.
 *
 * On Android, expo-symbols draws the Material Symbols glyph as font-scaled
 * text inside a fixed `size` box, so at large text sizes the glyph outgrows
 * its box and is clipped. Ask for a glyph shrunk by the font scale and keep
 * the box at the requested size. iOS draws SF Symbols as images, which do not
 * follow the text size. Use this instead of `SymbolView` everywhere.
 */
export function AppSymbol({ size = 24, style, ...props }: SymbolViewProps) {
  const { fontScale } = useWindowDimensions();
  if (process.env.EXPO_OS !== "android" || fontScale === 1) return <SymbolView {...props} size={size} style={style} />;
  return <SymbolView {...props} size={size / fontScale} style={[{ width: size, height: size }, style]} />;
}
