import assert from "node:assert/strict";
import test from "node:test";

import { layout } from "@meadtools/design-tokens";

import { contentWidthPadding, contentWidthStyle } from "../src/layout/content-width";

test("phone-width windows keep their full-width layout", () => {
  for (const width of [320, 375, 393, 430, 440]) {
    assert.equal(contentWidthStyle(width), undefined);
    assert.equal(contentWidthStyle(width, "wide"), undefined);
  }
});

test("a window exactly the cap wide is not capped", () => {
  assert.equal(contentWidthStyle(layout.contentWidth.readable), undefined);
  assert.equal(contentWidthStyle(layout.contentWidth.wide, "wide"), undefined);
});

test("wider windows center content at the readable width", () => {
  assert.deepEqual(contentWidthStyle(1024), {
    alignSelf: "center",
    maxWidth: layout.contentWidth.readable,
    width: "100%"
  });
});

test("lists use the wider cap", () => {
  assert.equal(contentWidthStyle(800, "wide"), undefined);
  assert.equal(contentWidthStyle(1366, "wide")?.maxWidth, layout.contentWidth.wide);
  assert.ok(layout.contentWidth.wide > layout.contentWidth.readable);
});

test("an unmeasured window is left alone", () => {
  assert.equal(contentWidthStyle(0), undefined);
  assert.equal(contentWidthStyle(Number.NaN), undefined);
});

test("scroll content pads to the column and keeps its own inset", () => {
  // iPad Pro 13-inch landscape: (1376 - 720) / 2 + 24
  assert.deepEqual(contentWidthPadding(1376, "readable", 24), { paddingHorizontal: 352 });
  assert.deepEqual(contentWidthPadding(1280, "wide", 16), { paddingHorizontal: 176 });
});

test("scroll views no wider than the column get no padding", () => {
  for (const width of [375, 402, 440, 720, 0, Number.NaN]) {
    assert.equal(contentWidthPadding(width, "readable", 16), undefined, String(width));
  }
});
