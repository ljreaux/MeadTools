import type { ReactNode } from "react";
import { Platform, StyleSheet } from "react-native";
import { SafeAreaView as NativeSafeAreaView } from "react-native-screens/experimental";

/**
 * Keeps a stack clear of what iOS lays beside it. iPadOS lays a tab's
 * content out under the sidebar when it is shown beside it and insets the
 * safe area by the sidebar's width; the iPhone Duo puts its tab bar on the
 * trailing edge and its camera in the top trailing corner, and insets the
 * safe area on that side. Screens laid out for phones don't expect a side
 * inset, so the whole stack, headers included, moves over instead. Both
 * insets are zero on other iPhones, on Android and while the sidebar is
 * hidden or floating over the content.
 */
export function SideInset({ children }: { children: ReactNode }) {
  if (Platform.OS !== "ios") return children;
  return (
    <NativeSafeAreaView edges={{ left: true, right: true }} style={styles.fill}>
      {children}
    </NativeSafeAreaView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
