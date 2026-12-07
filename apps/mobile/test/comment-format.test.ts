import assert from "node:assert/strict";
import test from "node:test";

import { formatComment, type CommentFormat } from "../src/recipes/comment-format";

const placeholders = { text: "text", code: "code", linkText: "link text", item: "item", quote: "quote", spoiler: "spoiler" };
const apply = (format: CommentFormat, text: string, start: number, end = start) =>
  formatComment(format, text, { start, end }, placeholders);
const selected = ({ text, selection }: ReturnType<typeof apply>) => text.slice(selection.start, selection.end);

test("bold, italic and spoiler wrap the selection and keep it selected", () => {
  const bold = apply("bold", "use 71B yeast", 4, 7);
  assert.equal(bold.text, "use **71B** yeast");
  assert.equal(selected(bold), "71B");
  assert.equal(apply("italic", "a b", 2, 3).text, "a *b*");
  const spoiler = apply("spoiler", "it ends", 3, 7);
  assert.equal(spoiler.text, "it ||ends||");
  assert.equal(selected(spoiler), "ends");
});

test("with nothing selected a button inserts a placeholder to type over", () => {
  const bold = apply("bold", "Hi ", 3);
  assert.equal(bold.text, "Hi **text**");
  assert.equal(selected(bold), "text");
  assert.equal(selected(apply("spoiler", "", 0)), "spoiler");
});

test("code is inline for one line and a fenced block for several", () => {
  assert.equal(apply("code", "run npm", 4, 7).text, "run `npm`");
  const block = apply("code", "a\nb", 0, 3);
  assert.equal(block.text, "```\na\nb\n```");
  assert.equal(selected(block), "a\nb");
});

test("a link selects the address to fill in", () => {
  const link = apply("link", "see wiki", 4, 8);
  assert.equal(link.text, "see [wiki](https://)");
  assert.equal(selected(link), "https://");
  assert.equal(apply("link", "", 0).text, "[link text](https://)");
});

test("lists and quotes change every line the selection touches", () => {
  const text = "intro\nhoney\nwater\n";
  assert.equal(apply("numberedList", text, 8, 14).text, "intro\n1. honey\n2. water\n");
  assert.equal(apply("bulletedList", text, 7).text, "intro\n- honey\nwater\n");
  assert.equal(apply("bulletedList", "", 0).text, "- item");
  assert.equal(apply("quote", "> kept\nnew", 0, 10).text, "> kept\n> new");
  assert.equal(apply("quote", "", 0).text, "> quote");
});
