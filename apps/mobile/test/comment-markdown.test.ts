import assert from "node:assert/strict";
import test from "node:test";

import {
  commentLinkDefinitions,
  hasSpoiler,
  parseCommentMarkdown,
  safeCommentLink,
  spoilerMask
} from "../src/recipes/comment-markdown";

function firstParagraph(text: string) {
  const node = parseCommentMarkdown(text).children[0];
  assert.equal(node?.type, "paragraph");
  return node.type === "paragraph" ? node.children : [];
}

test("comments parse GitHub-flavoured Markdown, as on the web", () => {
  const tree = parseCommentMarkdown("# Notes\n\n**Bold** ~~gone~~ www.meadtools.com\n\n- [x] done\n\n| A | B |\n| - | - |\n| 1 | 2 |");
  assert.deepEqual(tree.children.map((node) => node.type), ["heading", "paragraph", "list", "table"]);
  const paragraph = tree.children[1];
  assert.ok(paragraph?.type === "paragraph");
  assert.deepEqual(paragraph.children.map((node) => node.type), ["strong", "text", "delete", "text", "link"]);
  const list = tree.children[2];
  assert.ok(list?.type === "list");
  assert.equal(list.children[0]?.checked, true);
});

test("||text|| becomes a spoiler, also around formatting", () => {
  assert.deepEqual(firstParagraph("The yeast was ||71B|| all along"), [
    { type: "text", value: "The yeast was " },
    { type: "spoiler", children: [{ type: "text", value: "71B" }] },
    { type: "text", value: " all along" }
  ]);

  const around = firstParagraph("||**secret** honey||");
  assert.equal(around.length, 1);
  assert.equal(around[0]?.type, "spoiler");
  assert.deepEqual(
    around[0]?.type === "spoiler" ? around[0].children.map((node) => node.type) : [],
    ["strong", "text"]
  );

  const inside = firstParagraph("**a ||b||**");
  assert.ok(inside[0]?.type === "strong" && inside[0].children[1]?.type === "spoiler");
  assert.equal(hasSpoiler(parseCommentMarkdown("**a ||b||**")), true);
});

test("markers without a pair or content, and code, stay as written", () => {
  assert.deepEqual(firstParagraph("a || b"), [{ type: "text", value: "a || b" }]);
  assert.deepEqual(firstParagraph("empty |||| here"), [{ type: "text", value: "empty |||| here" }]);
  const code = firstParagraph("`||not a spoiler||`");
  assert.deepEqual(code.map((node) => node.type), ["inlineCode"]);
  assert.equal(hasSpoiler(parseCommentMarkdown("```\n||block||\n```")), false);
});

test("only web and email links open, and references resolve", () => {
  assert.equal(safeCommentLink(" https://meadtools.com "), "https://meadtools.com");
  assert.equal(safeCommentLink("mailto:a@b.c"), "mailto:a@b.c");
  assert.equal(safeCommentLink("javascript:alert(1)"), null);
  assert.equal(safeCommentLink("meadtools://recipes/1"), null);
  const tree = parseCommentMarkdown("See [the wiki][w].\n\n[w]: https://meadmaking.wiki");
  assert.equal(commentLinkDefinitions(tree).get("w"), "https://meadmaking.wiki");
});

test("a hidden spoiler is blank space as wide as its words, formatting included", () => {
  const [spoiler] = firstParagraph("||**71B** yeast||");
  assert.ok(spoiler?.type === "spoiler");
  const mask = spoiler.type === "spoiler" ? spoilerMask(spoiler.children) : "";
  assert.equal(mask, "\u2007\u2007\u2007 \u2007\u2007\u2007\u2007\u2007");
});
