import type { ReactNode } from "react";
import { Platform, StyleSheet } from "react-native";
import { SafeAreaView as NativeSafeAreaView } from "react-native-screens/experimental";

/**
 * Keeps a tab's stack beside the iPad sidebar. iPadOS lays a tab's content
 * out under the sidebar when it is shown beside it and insets the safe area
 * by the sidebar's width; screens laid out for phones don't expect a side
 * inset, so the whole stack, headers included, moves over instead. The
 * inset is zero on iPhone, on Android and while the sidebar is hidden or
 * floating over the content.
 */
export function SidebarInset({ children }: { children: ReactNode }) {
  if (Platform.OS !== "ios") return children;
  return (
    <NativeSafeAreaView edges={{ left: true }} style={styles.fill}>
      {children}
    </NativeSafeAreaView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
