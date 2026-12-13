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
 * layout stays exactly as it was. Use it on views that don't scroll; scroll
 * views use `contentWidthPadding`. Sizes by window width, never by device.
 */
export function contentWidthStyle(
  windowWidth: number,
  kind: ContentWidthKind = "readable"
): ContentWidthStyle | undefined {
  const maxWidth = layout.contentWidth[kind];
  if (!(windowWidth > maxWidth)) return undefined;
  return { alignSelf: "center", maxWidth, width: "100%" };
}

/**
 * The same centered column for a scroll view's content, made with side
 * padding so the content still spans the scroll view. iOS only starts a
 * scroll from a touch on the content, so a narrower content view would leave
 * the margins unscrollable. `inset` is the content's own side padding, kept
 * inside the column. Scroll views no wider than the column (every phone) get
 * `undefined`.
 */
export function contentWidthPadding(
  scrollViewWidth: number,
  kind: ContentWidthKind = "readable",
  inset = 0
): { paddingHorizontal: number } | undefined {
  const maxWidth = layout.contentWidth[kind];
  if (!(scrollViewWidth > maxWidth)) return undefined;
  return { paddingHorizontal: (scrollViewWidth - maxWidth) / 2 + inset };
}
