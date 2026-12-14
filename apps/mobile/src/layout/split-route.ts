import type { SplitLayoutMode } from "./window-class";

/** The routes of one list in a split layout. */
export type SplitRoutes = {
  /** The list's route, such as "/brews". */
  rootPath: string;
  /**
   * Matches an item's detail route, capturing the item's id first, such as
   * /^\/brews\/([^/]+)$/.
   */
  detailPath: RegExp;
};

/** Where a path sits among a tab's lists: one's own route or one's item. */
export type SplitRouteMatch =
  | { section: number; kind: "root" }
  | { section: number; kind: "detail"; selectedId: string };

/** The first list whose own route or detail route is the path, if any. */
export function matchSplitRoute(sections: readonly SplitRoutes[], pathname: string): SplitRouteMatch | null {
  for (const [section, routes] of sections.entries()) {
    if (pathname === routes.rootPath) return { section, kind: "root" };
    const detail = routes.detailPath.exec(pathname);
    if (detail) return { section, kind: "detail", selectedId: decodeURIComponent(detail[1]) };
  }
  return null;
}

/** What a split layout shows: which list, its open item and whether the list is beside the stack. */
export type SplitState = {
  section: number;
  selectedId: string | undefined;
  listShown: boolean;
};

/**
 * The split's state for a new path. A sheet over the stack, a screen under
 * an item or another tab in front moves the path elsewhere; the list, its
 * selection and whether it shows stay as they were until the tab's own list
 * and detail routes change them, or a full-width route hides the list.
 */
export function nextSplitState(
  previous: SplitState,
  match: SplitRouteMatch | null,
  pathname: string,
  fullWidthPaths: readonly string[]
): SplitState {
  if (match) {
    return {
      section: match.section,
      selectedId: match.kind === "detail" ? match.selectedId : undefined,
      listShown: true
    };
  }
  return { ...previous, listShown: fullWidthPaths.includes(pathname) ? false : previous.listShown };
}

/**
 * How to open an item from a list:
 * - push when stacked, or from the split's placeholder, so back returns to it;
 * - replace the open item when split, so the stack stays one item deep;
 * - from a screen under the open item, go back to the list's placeholder
 *   first, then push.
 */
export type SplitOpenAction = "push" | "replace" | "dismissToRootThenPush";

export function splitOpenAction(mode: SplitLayoutMode, match: SplitRouteMatch | null): SplitOpenAction {
  if (mode !== "split" || match?.kind === "root") return "push";
  if (match?.kind === "detail") return "replace";
  return "dismissToRootThenPush";
}
