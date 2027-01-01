import { router, useNavigation } from "expo-router";
import { useCallback } from "react";

/**
 * Closes this screen after a save, unless the brewer already left it while
 * the save was on its way; going back then would close whatever is open now.
 * Returns whether it closed.
 */
export function useCloseScreen() {
  const navigation = useNavigation();
  return useCallback(() => {
    if (!navigation.isFocused()) return false;
    router.back();
    return true;
  }, [navigation]);
}
