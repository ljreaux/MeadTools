import { createContext, use, useCallback, useState } from "react";
import { type LayoutChangeEvent, useWindowDimensions } from "react-native";

import { contentWidthPadding, contentWidthStyle, type ContentWidthKind } from "./content-width";

/**
 * The width of the pane a screen sits in, when it is narrower than the
 * window, such as either side of a split layout.
 */
export const PaneWidthContext = createContext<number | null>(null);

/** `contentWidthStyle` for the current window; re-renders on resize. */
export function useContentWidth(kind: ContentWidthKind = "readable") {
  const { width } = useWindowDimensions();
  return contentWidthStyle(width, kind);
}

/**
 * Centers a scroll view's content at a readable width. Pass `onLayout` to the
 * scroll view and add `style` to its `contentContainerStyle`; `inset` is that
 * content's side padding. The scroll view's own width counts, so sheets and
 * side-by-side panes narrower than the window get the right margins. Until
 * the scroll view is measured, its pane's or the window's width stands in.
 * Android can first lay out a newly pushed screen at the window's width, so
 * a measurement never counts for more than the pane it is in.
 */
export function useScrollContentWidth(kind: ContentWidthKind = "readable", inset = 0) {
  const { width: windowWidth } = useWindowDimensions();
  const paneWidth = use(PaneWidthContext) ?? windowWidth;
  const [measuredWidth, setMeasuredWidth] = useState<number | null>(null);
  const onLayout = useCallback((event: LayoutChangeEvent) => {
    // A list with nothing to show also passes its empty component's layout
    // to its own onLayout. That component sits centered or stretched inside
    // the content's side padding, so its offset counts twice; the scroll
    // view itself is at x 0.
    const { x, width } = event.nativeEvent.layout;
    setMeasuredWidth(width + 2 * x);
  }, []);
  return { onLayout, style: contentWidthPadding(Math.min(measuredWidth ?? paneWidth, paneWidth), kind, inset) };
}
