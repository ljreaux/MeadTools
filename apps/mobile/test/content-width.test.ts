import assert from "node:assert/strict";
import test from "node:test";

import { layout } from "@meadtools/design-tokens";

import { contentWidthStyle } from "../src/layout/content-width";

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
