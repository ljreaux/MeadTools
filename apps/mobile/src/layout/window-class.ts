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

export type SplitLayoutMode = "split" | "stack";

/**
 * A list beside its selected item needs an expanded window: at medium widths
 * the two panes would leave the detail narrower than a phone.
 */
export function splitLayoutModeFor(windowClass: WindowClass): SplitLayoutMode {
  return windowClass === "expanded" ? "split" : "stack";
}

/** Width of the list pane beside a detail pane. */
export function splitListPaneWidth(windowWidth: number) {
  // A third of the window, kept between a phone's width and a readable list.
  return Math.round(Math.min(420, Math.max(320, windowWidth * 0.34)));
}
