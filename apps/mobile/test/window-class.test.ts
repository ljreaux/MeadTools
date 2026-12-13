import assert from "node:assert/strict";
import test from "node:test";

import {
  splitLayoutModeFor,
  splitListPaneWidth,
  WINDOW_CLASS_BREAKPOINTS,
  windowClassFor
} from "../src/layout/window-class";

test("phone-width windows are compact", () => {
  for (const width of [320, 375, 393, 402, 430, 440, 599]) {
    assert.equal(windowClassFor(width), "compact", String(width));
  }
});

test("medium covers 600 up to 839", () => {
  assert.equal(windowClassFor(WINDOW_CLASS_BREAKPOINTS.medium), "medium");
  assert.equal(windowClassFor(744), "medium"); // iPad mini portrait
  assert.equal(windowClassFor(839.5), "medium");
});

test("expanded starts at 840", () => {
  assert.equal(windowClassFor(WINDOW_CLASS_BREAKPOINTS.expanded), "expanded");
  assert.equal(windowClassFor(1032), "expanded"); // iPad Pro 13-inch portrait
  assert.equal(windowClassFor(1376), "expanded"); // iPad Pro 13-inch landscape
  assert.equal(windowClassFor(1280), "expanded"); // Pixel Tablet landscape
});

test("an unmeasured window is compact", () => {
  assert.equal(windowClassFor(0), "compact");
  assert.equal(windowClassFor(Number.NaN), "compact");
});

test("only expanded windows split a list from its detail", () => {
  assert.equal(splitLayoutModeFor("compact"), "stack");
  assert.equal(splitLayoutModeFor("medium"), "stack");
  assert.equal(splitLayoutModeFor("expanded"), "split");
});

test("the list pane stays between a phone's width and a readable list", () => {
  assert.equal(splitListPaneWidth(840), 320);
  assert.equal(splitListPaneWidth(1032), 351);
  assert.equal(splitListPaneWidth(1376), 420);
  assert.equal(splitListPaneWidth(2560), 420);
});
