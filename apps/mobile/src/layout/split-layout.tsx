import { createContext, use, useMemo, useState, type ReactNode } from "react";
import { router, usePathname, type Href } from "expo-router";
import { Dimensions, Platform, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SafeAreaView as NativeSafeAreaView } from "react-native-screens/experimental";

import { spacing, typography } from "@meadtools/design-tokens";

import { useThemeColors } from "@/hooks/useThemeColors";

import { SidebarInset } from "./sidebar-inset";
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

/** One list and the routes that open beside it. */
export type SplitSection = {
  /** The list's route, such as "/brews". */
  rootPath: string;
  /**
   * Matches an item's detail route, capturing the item's id first, such as
   * /^\/brews\/([^/]+)$/. Screens under it keep the item selected.
   */
  detailPath: RegExp;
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
  children
}: {
  sections: readonly SplitSection[];
  /** Routes that use the whole window, such as an editor; the list waits behind them. */
  fullWidthPaths?: readonly string[];
  children: ReactNode;
}) {
  const mode = useSplitLayoutMode();
  const { width: windowWidth } = useWindowDimensions();
  // The tab's own width: less than the window's beside the iPad sidebar.
  const [rowWidth, setRowWidth] = useState<number>();
  const width = rowWidth ?? windowWidth;
  const pathname = usePathname();

  let matched = -1;
  let detail: RegExpExecArray | null = null;
  for (const [index, section] of sections.entries()) {
    if (pathname === section.rootPath) {
      matched = index;
      break;
    }
    detail = section.detailPath.exec(pathname);
    if (detail) {
      matched = index;
      break;
    }
  }

  // A sheet over the stack, a screen under an item, or another tab in front
  // moves the path elsewhere; the section, selection and list stay as they
  // were until the tab's own list and detail routes change them.
  const [activeSection, setActiveSection] = useState(0);
  const nextActiveSection = matched >= 0 ? matched : activeSection;
  if (nextActiveSection !== activeSection) setActiveSection(nextActiveSection);
  const [selectedId, setSelectedId] = useState<string>();
  const nextSelectedId = matched >= 0 ? (detail ? decodeURIComponent(detail[1]) : undefined) : selectedId;
  if (nextSelectedId !== selectedId) setSelectedId(nextSelectedId);
  const [listShown, setListShown] = useState(true);
  const nextListShown = matched >= 0 ? true : fullWidthPaths.includes(pathname) ? false : listShown;
  if (nextListShown !== listShown) setListShown(nextListShown);

  const section = sections[nextActiveSection];
  const atRoot = matched >= 0 && !detail;
  const atDetail = detail !== null;
  const rootPath = section.rootPath;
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
          // From a screen under the open item, go back to the list's own
          // placeholder first.
          router.dismissTo(rootPath as Href);
          router.push(href);
        }
      }
    }),
    [mode, nextSelectedId, atRoot, atDetail, rootPath]
  );
  const split = mode === "split";
  const listWidth = splitListPaneWidth(width);
  const listBeside = split && nextListShown;

  return (
    <SplitLayoutContext value={value}>
      <SidebarInset>
        <View onLayout={(event) => setRowWidth(event.nativeEvent.layout.width)} style={styles.row}>
          {split ? (
            // Hidden rather than removed behind a full-width screen, so the
            // list keeps its search, filters and scroll position.
            <PaneWidthContext value={listWidth}>
              <ListPane hidden={!nextListShown} key={nextActiveSection} title={section.title} width={listWidth}>
                {section.list}
              </ListPane>
            </PaneWidthContext>
          ) : null}
          <PaneWidthContext value={listBeside ? width - listWidth : null}>
            <View style={styles.fill}>{children}</View>
          </PaneWidthContext>
        </View>
      </SidebarInset>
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
  const window = useWindowDimensions();
  const screen = Dimensions.get("screen");
  // An iPad window smaller than the screen (a resized or tiled window) has
  // its window controls at its top-left corner, over the list's title; move
  // the title below them, as a native large title sits below its bar.
  const windowed =
    Platform.OS === "ios" && (window.width < screen.width || window.height < screen.height);
  const paneStyle = [
    styles.listPane,
    { backgroundColor: colors.background, borderRightColor: colors.border, width },
    hidden && styles.hidden
  ];
  const content = (
    <>
      <Text
        accessibilityRole="header"
        style={[styles.title, { color: colors.text }, windowed && styles.titleBelowWindowControls]}
      >
        {title}
      </Text>
      <View style={styles.fill}>{children}</View>
    </>
  );
  // The pane's size sits on a plain View: the native safe area view does not
  // take a width. On iOS the native safe area also covers the floating tab
  // bar; its side is left to SidebarInset, around the whole split, since
  // this view would take the iPad sidebar's inset again from the screen.
  // On Android the tab bar sits above the navigation bar already, and a
  // native safe area view that appears mid-rotation can miss the status bar,
  // so pad by the window's insets, which follow rotation.
  return Platform.OS === "ios" ? (
    <View style={paneStyle}>
      <NativeSafeAreaView edges={{ top: true, bottom: true }} style={styles.fill}>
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

/** The height of a navigation bar, which holds an iPad window's controls. */
const WINDOW_CONTROLS_HEIGHT = 44;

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
  titleBelowWindowControls: { paddingTop: spacing.md + WINDOW_CONTROLS_HEIGHT },
  placeholder: { alignItems: "center", flex: 1, justifyContent: "center", padding: spacing.xl },
  placeholderText: { fontSize: typography.size.body, textAlign: "center" }
});
