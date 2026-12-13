import { createContext, use, useMemo, useState, type ReactNode } from "react";
import { router, usePathname, type Href } from "expo-router";
import { Platform, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SafeAreaView as NativeSafeAreaView } from "react-native-screens/experimental";

import { spacing, typography } from "@meadtools/design-tokens";

import { useThemeColors } from "@/hooks/useThemeColors";

import { PaneWidthContext } from "./use-content-width";
import { useSplitLayoutMode } from "./use-window-class";
import { splitListPaneWidth, type SplitLayoutMode } from "./window-class";

type SplitLayoutValue = {
  mode: SplitLayoutMode;
  /** The item open beside the list, if any. */
  selectedId: string | undefined;
  /** Opens an item: beside the list when split, pushed onto the stack otherwise. */
  open: (href: Href) => void;
};

const SplitLayoutContext = createContext<SplitLayoutValue | null>(null);

/**
 * How a screen inside a tab with a split layout should open items. Outside a
 * split layout it pushes, as phones always have.
 */
export function useSplitLayout(): SplitLayoutValue {
  return use(SplitLayoutContext) ?? { mode: "stack", selectedId: undefined, open: (href) => router.push(href) };
}

/**
 * A list beside the tab's stack on expanded windows; just the stack otherwise.
 *
 * The tab's `_layout` passes its list as `list` and its `<Stack>` as
 * `children`. When split, the stack's first screen should show a placeholder
 * (the list is already beside it) and its detail screens hide their back
 * buttons. The stack stays in the same place in the tree in both modes, so
 * crossing a breakpoint keeps the open screen, its input and its history;
 * routes and deep links are unchanged.
 */
export function SplitLayout({
  list,
  rootPath,
  detailPath,
  fullWidthPaths = [],
  title,
  children
}: {
  list: ReactNode;
  /** The tab's list route, such as "/brews". */
  rootPath: string;
  /**
   * Matches an item's detail route and the routes under it, capturing the
   * item's id first, such as /^\/brews\/([^/]+)/.
   */
  detailPath: RegExp;
  /** Routes that use the whole window, such as an editor; the list waits behind them. */
  fullWidthPaths?: readonly string[];
  /** The list pane's heading. */
  title: string;
  children: ReactNode;
}) {
  const mode = useSplitLayoutMode();
  const { width } = useWindowDimensions();
  const pathname = usePathname();
  const atRoot = pathname === rootPath;
  const detail = detailPath.exec(pathname);

  // A sheet over the stack, or another tab in front, moves the path elsewhere;
  // the selection and the list stay as they were until the tab's own routes
  // change them.
  const [selectedId, setSelectedId] = useState<string>();
  const nextSelectedId = detail ? decodeURIComponent(detail[1]) : atRoot ? undefined : selectedId;
  if (nextSelectedId !== selectedId) setSelectedId(nextSelectedId);
  const [listShown, setListShown] = useState(true);
  const nextListShown = atRoot || detail ? true : fullWidthPaths.includes(pathname) ? false : listShown;
  if (nextListShown !== listShown) setListShown(nextListShown);

  const atDetail = detail?.[0] === pathname;
  const value = useMemo<SplitLayoutValue>(
    () => ({
      mode,
      selectedId: nextSelectedId,
      open: (href) => {
        if (mode !== "split" || atRoot) {
          // From the placeholder, push so back returns to it.
          router.push(href);
        } else if (atDetail) {
          // Replace the open item, so the stack stays one item deep.
          router.replace(href);
        } else {
          // From a screen under the open item, go back to the placeholder first.
          router.dismissAll();
          router.push(href);
        }
      }
    }),
    [mode, nextSelectedId, atRoot, atDetail]
  );
  const split = mode === "split";
  const listWidth = splitListPaneWidth(width);
  const listBeside = split && nextListShown;

  return (
    <SplitLayoutContext value={value}>
      <View style={styles.row}>
        {split ? (
          // Hidden rather than removed behind a full-width screen, so the
          // list keeps its search, filters and scroll position.
          <PaneWidthContext value={listWidth}>
            <ListPane hidden={!nextListShown} title={title} width={listWidth}>
              {list}
            </ListPane>
          </PaneWidthContext>
        ) : null}
        <PaneWidthContext value={listBeside ? width - listWidth : null}>
          <View style={styles.fill}>{children}</View>
        </PaneWidthContext>
      </View>
    </SplitLayoutContext>
  );
}

function ListPane({
  hidden,
  title,
  width,
  children
}: {
  hidden: boolean;
  title: string;
  width: number;
  children: ReactNode;
}) {
  const { colors } = useThemeColors();
  const insets = useSafeAreaInsets();
  const paneStyle = [
    styles.listPane,
    { backgroundColor: colors.background, borderRightColor: colors.border, width },
    hidden && styles.hidden
  ];
  const content = (
    <>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
        {title}
      </Text>
      <View style={styles.fill}>{children}</View>
    </>
  );
  // The pane's size sits on a plain View: the native safe area view does not
  // take a width. On iOS the native safe area also covers the floating tab
  // bar. On Android the tab bar sits above the navigation bar already, and a
  // native safe area view that appears mid-rotation can miss the status bar,
  // so pad by the window's insets, which follow rotation.
  return Platform.OS === "ios" ? (
    <View style={paneStyle}>
      <NativeSafeAreaView edges={{ top: true, bottom: true, left: true }} style={styles.fill}>
        {content}
      </NativeSafeAreaView>
    </View>
  ) : (
    <View style={[paneStyle, { paddingLeft: insets.left, paddingTop: insets.top }]}>{content}</View>
  );
}

/** The detail pane before anything is selected. */
export function SplitPlaceholder({ message }: { message: string }) {
  const { colors } = useThemeColors();
  return (
    <View style={[styles.placeholder, { backgroundColor: colors.background }]}>
      <Text style={[styles.placeholderText, { color: colors.textMuted }]}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: "row" },
  fill: { flex: 1 },
  listPane: { borderRightWidth: StyleSheet.hairlineWidth },
  hidden: { display: "none" },
  title: {
    fontSize: typography.size.title,
    fontWeight: typography.weight.bold,
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md
  },
  placeholder: { alignItems: "center", flex: 1, justifyContent: "center", padding: spacing.xl },
  placeholderText: { fontSize: typography.size.body, textAlign: "center" }
});
