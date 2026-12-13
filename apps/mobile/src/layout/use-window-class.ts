import { useWindowDimensions } from "react-native";

import { windowClassFor } from "./window-class";

/** The current window's size class; re-renders when the window resizes. */
export function useWindowClass() {
  return windowClassFor(useWindowDimensions().width);
}
