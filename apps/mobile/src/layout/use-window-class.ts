import { useWindowDimensions } from "react-native";

import { splitLayoutModeFor, windowClassFor } from "./window-class";

/** The current window's size class; re-renders when the window resizes. */
export function useWindowClass() {
  return windowClassFor(useWindowDimensions().width);
}

/** Whether lists show beside their selected item ("split") or stack ("stack"). */
export function useSplitLayoutMode() {
  return splitLayoutModeFor(useWindowClass());
}
