import type { QueryClient } from "@tanstack/react-query";
import * as Network from "expo-network";
import { useEffect } from "react";
import { AppState, Platform } from "react-native";

const online = (state: Network.NetworkState) =>
  state.isConnected === true && state.isInternetReachable !== false;

/**
 * Loads open screens again that failed to load, once the connection returns or
 * the app comes back to the front. Screens that did load are left alone, so a
 * form being filled in never changes underneath the brewer.
 */
export function useRetryFailedQueries(queryClient: QueryClient) {
  useEffect(() => {
    if (Platform.OS === "web") return;
    const retry = () =>
      void queryClient.refetchQueries({
        type: "active",
        predicate: (query) => query.state.status === "error"
      });
    let wasOnline: boolean | null = null;
    const network = Network.addNetworkStateListener((state) => {
      const isOnline = online(state);
      if (isOnline && wasOnline === false) retry();
      wasOnline = isOnline;
    });
    void Network.getNetworkStateAsync()
      .then((state) => {
        wasOnline ??= online(state);
      })
      .catch(() => undefined);
    let wasAway = false;
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "background") wasAway = true;
      if (state === "active" && wasAway) {
        wasAway = false;
        retry();
      }
    });
    return () => {
      network.remove();
      appState.remove();
    };
  }, [queryClient]);
}
