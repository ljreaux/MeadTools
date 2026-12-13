import { layout } from "@meadtools/design-tokens";

export type ContentWidthKind = keyof typeof layout.contentWidth;

export type ContentWidthStyle = {
  alignSelf: "center";
  maxWidth: number;
  width: "100%";
};

/**
 * Centers a column of content at a readable width once the window is wider
 * than that width. Narrower windows (every phone) get `undefined`, so their
 * layout stays exactly as it was. Apply it to a scroll view's
 * `contentContainerStyle` (or a column's style) so the scroll view and its
 * background still fill the window. Sizes by window width, never by device.
 */
export function contentWidthStyle(
  windowWidth: number,
  kind: ContentWidthKind = "readable"
): ContentWidthStyle | undefined {
  const maxWidth = layout.contentWidth[kind];
  if (!(windowWidth > maxWidth)) return undefined;
  return { alignSelf: "center", maxWidth, width: "100%" };
}
