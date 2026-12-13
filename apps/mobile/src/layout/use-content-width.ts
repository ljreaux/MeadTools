import { useWindowDimensions } from "react-native";

import { contentWidthStyle, type ContentWidthKind } from "./content-width";

/** `contentWidthStyle` for the current window; re-renders on resize. */
export function useContentWidth(kind: ContentWidthKind = "readable") {
  const { width } = useWindowDimensions();
  return contentWidthStyle(width, kind);
}
