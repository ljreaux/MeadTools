/**
 * Window-size classes, after Material's: compact below 600dp, medium from 600
 * to 839dp and expanded from 840dp. They come from the window's width, never
 * the device type, because an iPad or Android window can be as narrow as a
 * phone. React Native reports iOS points and Android dp, which match here.
 */
export type WindowClass = "compact" | "medium" | "expanded";

export const WINDOW_CLASS_BREAKPOINTS = {
  medium: 600,
  expanded: 840
} as const;

export function windowClassFor(width: number): WindowClass {
  if (!(width >= WINDOW_CLASS_BREAKPOINTS.medium)) return "compact";
  return width >= WINDOW_CLASS_BREAKPOINTS.expanded ? "expanded" : "medium";
}
