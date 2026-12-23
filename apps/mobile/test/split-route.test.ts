import assert from "node:assert/strict";
import test from "node:test";

import {
  matchSplitRoute,
  nextSplitState,
  splitOpenAction,
  type SplitRoutes,
  type SplitState
} from "../src/layout/split-route";

// The routes the Brews, Inventory and Tools tabs pass to their split layouts.
const brews: SplitRoutes[] = [
  { rootPath: "/brews", detailPath: /^\/brews\/([^/]+)$/ }
];
const inventory: SplitRoutes[] = [
  {
    rootPath: "/inventory",
    detailPath:
      /^\/inventory\/(?!(?:meads|equipment|organization|costs)$)([^/]+)$/
  },
  { rootPath: "/inventory/meads", detailPath: /^\/inventory\/mead\/([^/]+)$/ },
  {
    rootPath: "/inventory/equipment",
    detailPath: /^\/inventory\/equipment\/([^/]+)$/
  }
];
const tools: SplitRoutes[] = [
  { rootPath: "/tools", detailPath: /^\/tools\/([^/]+)$/ }
];
const inventoryFullWidth = ["/inventory/organization", "/inventory/costs"];

const initial: SplitState = {
  section: 0,
  selectedId: undefined,
  listShown: true
};

test("a list's own route and its items match that list", () => {
  assert.deepEqual(matchSplitRoute(brews, "/brews"), {
    section: 0,
    kind: "root"
  });
  assert.deepEqual(matchSplitRoute(brews, "/brews/abc-123"), {
    section: 0,
    kind: "detail",
    selectedId: "abc-123"
  });
  assert.deepEqual(matchSplitRoute(inventory, "/inventory/meads"), {
    section: 1,
    kind: "root"
  });
  assert.deepEqual(matchSplitRoute(inventory, "/inventory/mead/7"), {
    section: 1,
    kind: "detail",
    selectedId: "7"
  });
  assert.deepEqual(matchSplitRoute(inventory, "/inventory/42"), {
    section: 0,
    kind: "detail",
    selectedId: "42"
  });
});

test("each tool opens beside the Tools list, and screens under Hydrometers stay below it", () => {
  assert.deepEqual(matchSplitRoute(tools, "/tools"), {
    section: 0,
    kind: "root"
  });
  assert.deepEqual(matchSplitRoute(tools, "/tools/abv"), {
    section: 0,
    kind: "detail",
    selectedId: "abv"
  });
  assert.deepEqual(matchSplitRoute(tools, "/tools/hydrometers"), {
    section: 0,
    kind: "detail",
    selectedId: "hydrometers"
  });
  const hydrometers = nextSplitState(
    initial,
    matchSplitRoute(tools, "/tools/hydrometers"),
    "/tools/hydrometers",
    []
  );
  for (const path of [
    "/tools/hydrometers/device-1",
    "/tools/hydrometers/readings",
    "/tools/hydrometers/brews/7"
  ]) {
    const match = matchSplitRoute(tools, path);
    assert.equal(match, null, path);
    assert.deepEqual(
      nextSplitState(hydrometers, match, path, []),
      hydrometers,
      path
    );
    assert.equal(
      splitOpenAction("split", match),
      "dismissToRootThenPush",
      path
    );
  }
});

test("ids are decoded", () => {
  assert.deepEqual(matchSplitRoute(brews, "/brews/a%20b"), {
    section: 0,
    kind: "detail",
    selectedId: "a b"
  });
});

test("other routes in the tab, sheets and deeper screens match no list", () => {
  assert.equal(matchSplitRoute(brews, "/brews/abc/edit"), null);
  assert.equal(matchSplitRoute(brews, "/add-entry"), null);
  for (const path of inventoryFullWidth)
    assert.equal(matchSplitRoute(inventory, path), null, path);
});

test("choosing an item selects it, and the list's own route clears the selection", () => {
  const opened = nextSplitState(
    initial,
    matchSplitRoute(brews, "/brews/1"),
    "/brews/1",
    []
  );
  assert.deepEqual(opened, { section: 0, selectedId: "1", listShown: true });
  assert.deepEqual(
    nextSplitState(opened, matchSplitRoute(brews, "/brews"), "/brews", []),
    initial
  );
});

test("a sheet or another screen keeps the list and its selection", () => {
  const opened: SplitState = { section: 1, selectedId: "7", listShown: true };
  assert.deepEqual(
    nextSplitState(opened, null, "/add-entry", inventoryFullWidth),
    opened
  );
});

test("a full-width route hides the list, and the list's routes bring it back", () => {
  const hidden = nextSplitState(
    initial,
    null,
    "/inventory/costs",
    inventoryFullWidth
  );
  assert.equal(hidden.listShown, false);
  // A sheet over the full-width screen leaves the list hidden.
  assert.equal(
    nextSplitState(hidden, null, "/some-sheet", inventoryFullWidth).listShown,
    false
  );
  assert.equal(
    nextSplitState(
      hidden,
      matchSplitRoute(inventory, "/inventory"),
      "/inventory",
      inventoryFullWidth
    ).listShown,
    true
  );
});

test("stacked windows always push, as phones do", () => {
  for (const match of [
    null,
    matchSplitRoute(brews, "/brews"),
    matchSplitRoute(brews, "/brews/1")
  ]) {
    assert.equal(splitOpenAction("stack", match), "push");
  }
});

test("split windows push from the placeholder, replace an open item and unwind deeper screens", () => {
  assert.equal(
    splitOpenAction("split", matchSplitRoute(brews, "/brews")),
    "push"
  );
  assert.equal(
    splitOpenAction("split", matchSplitRoute(brews, "/brews/1")),
    "replace"
  );
  assert.equal(
    splitOpenAction("split", matchSplitRoute(brews, "/brews/1/settings")),
    "dismissToRootThenPush"
  );
});
