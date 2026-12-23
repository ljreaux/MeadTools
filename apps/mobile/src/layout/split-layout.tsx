import { createContext, use, useMemo, useState, type ReactNode } from "react";
import { router, usePathname, type Href } from "expo-router";
import {
  Dimensions,
  Platform,
  StyleSheet,
  Text,
  useWindowDimensions,
  View
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SafeAreaView as NativeSafeAreaView } from "react-native-screens/experimental";

import { spacing, typography } from "@meadtools/design-tokens";

import { useThemeColors } from "@/hooks/useThemeColors";

import { SideInset } from "./side-inset";
import {
  matchSplitRoute,
  nextSplitState,
  splitOpenAction,
  type SplitRoutes,
  type SplitState
} from "./split-route";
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
  return (
    use(SplitLayoutContext) ?? {
      mode: "stack",
      selectedId: undefined,
      open: (href) => router.push(href)
    }
  );
}

/**
 * Opens an item of a split tab from a modal when the window is split. The
 * modal closes and the tab's stack goes back to its list first, so the item
 * opens beside the list instead of on top of the item that was open. Callers
 * keep their own navigation for stacked windows.
 */
export function openInSplitTabFromModal(rootPath: string, href: Href) {
  router.dismiss();
  router.dismissTo(rootPath as Href);
  router.push(href);
}

/** One list and the routes that open beside it. */
export type SplitSection = SplitRoutes & {
  list: ReactNode;
  /** The list pane's heading. */
  title: string;
};

/**
 * A list beside the tab's stack on expanded windows; just the stack otherwise.
 *
 * The tab's `_layout` passes its `<Stack>` as `children` and one section per
 * list, such as stock and finished meads in Inventory. When split, a
 * section's own screen in the stack shows a placeholder (its list is already
 * beside it) and detail screens hide their back buttons. The stack stays in
 * the same place in the tree in both modes, so crossing a breakpoint keeps
 * the open screen, its input and its history; routes and deep links are
 * unchanged.
 */
export function SplitLayout({
  sections,
  fullWidthPaths = [],
  titleAccessory,
  stacked = false,
  children
}: {
  sections: readonly SplitSection[];
  /** Routes that use the whole window, such as an editor; the list waits behind them. */
  fullWidthPaths?: readonly string[];
  /** Shown before the list pane's heading, such as the account button. */
  titleAccessory?: ReactNode;
  /** Leaves the list out at any width, such as while signed out. */
  stacked?: boolean;
  children: ReactNode;
}) {
  const windowMode = useSplitLayoutMode();
  const mode = stacked ? "stack" : windowMode;
  const { width: windowWidth } = useWindowDimensions();
  // The tab's own width: less than the window's beside the iPad sidebar.
  const [rowWidth, setRowWidth] = useState<number>();
  const width = rowWidth ?? windowWidth;
  const pathname = usePathname();

  const match = matchSplitRoute(sections, pathname);
  const [state, setState] = useState<SplitState>({
    section: 0,
    selectedId: undefined,
    listShown: true
  });
  const next = nextSplitState(state, match, pathname, fullWidthPaths);
  if (
    next.section !== state.section ||
    next.selectedId !== state.selectedId ||
    next.listShown !== state.listShown
  ) {
    setState(next);
  }

  const section = sections[next.section];
  const action = splitOpenAction(mode, match);
  const rootPath = section.rootPath;
  const value = useMemo<SplitLayoutValue>(
    () => ({
      mode,
      selectedId: next.selectedId,
      open: (href) => {
        if (action === "push") {
          router.push(href);
        } else if (action === "replace") {
          router.replace(href);
        } else {
          router.dismissTo(rootPath as Href);
          router.push(href);
        }
      }
    }),
    [mode, next.selectedId, action, rootPath]
  );
  const split = mode === "split";
  const listWidth = splitListPaneWidth(width);
  const listBeside = split && next.listShown;

  return (
    <SplitLayoutContext value={value}>
      <SideInset>
        <View
          onLayout={(event) => setRowWidth(event.nativeEvent.layout.width)}
          style={styles.row}
        >
          {split ? (
            // Hidden rather than removed behind a full-width screen, so the
            // list keeps its search, filters and scroll position.
            <PaneWidthContext value={listWidth}>
              <ListPane
                accessory={titleAccessory}
                hidden={!next.listShown}
                key={next.section}
                title={section.title}
                width={listWidth}
              >
                {section.list}
              </ListPane>
            </PaneWidthContext>
          ) : null}
          <PaneWidthContext value={listBeside ? width - listWidth : null}>
            <View style={styles.fill}>{children}</View>
          </PaneWidthContext>
        </View>
      </SideInset>
    </SplitLayoutContext>
  );
}

function ListPane({
  accessory,
  hidden,
  title,
  width,
  children
}: {
  accessory?: ReactNode;
  hidden: boolean;
  title: string;
  width: number;
  children: ReactNode;
}) {
  const { colors } = useThemeColors();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const screen = Dimensions.get("screen");
  // An iPad window smaller than the screen (a resized or tiled window) has
  // its window controls at its top-left corner, over the list's title; move
  // the title below them, as a native large title sits below its bar.
  const windowed =
    Platform.OS === "ios" &&
    (window.width < screen.width || window.height < screen.height);
  const paneStyle = [
    styles.listPane,
    {
      backgroundColor: colors.background,
      borderRightColor: colors.border,
      width
    },
    hidden && styles.hidden
  ];
  const content = (
    <>
      {/* The accessory leads, as in the phone header: on iPad the floating
          tab bar covers the end of the list pane's top row. */}
      <View
        style={[styles.titleRow, windowed && styles.titleBelowWindowControls]}
      >
        {accessory}
        <Text
          accessibilityRole="header"
          style={[styles.title, { color: colors.text }]}
        >
          {title}
        </Text>
      </View>
      <View style={styles.fill}>{children}</View>
    </>
  );
  // The pane's size sits on a plain View: the native safe area view does not
  // take a width. On iOS the native safe area also covers the floating tab
  // bar; its side is left to SideInset, around the whole split, since
  // this view would take the iPad sidebar's inset again from the screen.
  // On Android the tab bar sits above the navigation bar already, and a
  // native safe area view that appears mid-rotation can miss the status bar,
  // so pad by the window's insets, which follow rotation.
  return Platform.OS === "ios" ? (
    <View style={paneStyle}>
      <NativeSafeAreaView
        edges={{ top: true, bottom: true }}
        style={styles.fill}
      >
        {content}
      </NativeSafeAreaView>
    </View>
  ) : (
    <View
      style={[paneStyle, { paddingLeft: insets.left, paddingTop: insets.top }]}
    >
      {content}
    </View>
  );
}

/** The detail pane before anything is selected. */
export function SplitPlaceholder({ message }: { message: string }) {
  const { colors } = useThemeColors();
  return (
    <View style={[styles.placeholder, { backgroundColor: colors.background }]}>
      <Text style={[styles.placeholderText, { color: colors.textMuted }]}>
        {message}
      </Text>
    </View>
  );
}

/** The height of a navigation bar, which holds an iPad window's controls. */
const WINDOW_CONTROLS_HEIGHT = 44;

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: "row" },
  fill: { flex: 1 },
  listPane: { borderRightWidth: StyleSheet.hairlineWidth },
  hidden: { display: "none" },
  titleRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md
  },
  title: {
    flex: 1,
    fontSize: typography.size.title,
    fontWeight: typography.weight.bold
  },
  titleBelowWindowControls: { paddingTop: spacing.md + WINDOW_CONTROLS_HEIGHT },
  placeholder: {
    alignItems: "center",
    flex: 1,
    justifyContent: "center",
    padding: spacing.xl
  },
  placeholderText: { fontSize: typography.size.body, textAlign: "center" }
});
