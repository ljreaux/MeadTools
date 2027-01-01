import { usePreventRemove } from "expo-router/react-navigation";

/**
 * Keeps a screen open while its save is on the way. The save ends by clearing
 * the form and moving on, which must not happen to whatever the brewer opened
 * in the meantime. Requests time out, so this never traps anyone for long.
 *
 * The screen also passes `saving` to its Cancel button to show why.
 */
export function useStayWhileSaving(saving: boolean) {
  usePreventRemove(saving, () => undefined);
}
