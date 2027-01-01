import type { Definition, Nodes, Paragraph, PhrasingContent, Root, Text } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { gfm } from "micromark-extension-gfm";

/** Text between `||` markers, hidden until the reader reveals it, as on the web. */
export type Spoiler = { type: "spoiler"; children: PhrasingContent[] };

declare module "mdast" {
  interface PhrasingContentMap {
    spoiler: Spoiler;
  }
}

/**
 * Parses a comment the way the web does (Markdown with GitHub's tables,
 * strikethrough, task lists and links), in JavaScript only. `||text||` in a
 * paragraph becomes a spoiler, also around bold, italic or links; code is
 * left as written.
 */
export function parseCommentMarkdown(text: string): Root {
  const tree = fromMarkdown(text, { extensions: [gfm()], mdastExtensions: [gfmFromMarkdown()] });
  visitParagraphs(tree, (paragraph) => {
    paragraph.children = withSpoilers(paragraph.children);
  });
  return tree;
}

/** Link targets named by reference, as in `[text][name]` with `[name]: https://…`. */
export function commentLinkDefinitions(tree: Root) {
  const definitions = new Map<string, string>();
  const walk = (node: Nodes) => {
    if (node.type === "definition") definitions.set((node as Definition).identifier, (node as Definition).url);
    if ("children" in node) node.children.forEach((child) => walk(child as Nodes));
  };
  walk(tree);
  return definitions;
}

export function hasSpoiler(node: Nodes | Spoiler): boolean {
  if (node.type === "spoiler") return true;
  return "children" in node && (node.children as (Nodes | Spoiler)[]).some(hasSpoiler);
}

/**
 * What a hidden spoiler shows: a figure space for each character, so the bar
 * is about as wide as the text, wraps between words and reads as nothing to a
 * screen reader.
 */
export function spoilerMask(nodes: PhrasingContent[]): string {
  const text = (node: PhrasingContent): string => {
    if (node.type === "break") return " ";
    if ("value" in node && typeof node.value === "string") return node.value;
    if ("children" in node) return (node.children as PhrasingContent[]).map(text).join("");
    return "";
  };
  return nodes.map(text).join("").replace(/\S/gu, "\u2007");
}

/** Only web and email links open from a comment. */
export function safeCommentLink(url: string) {
  return /^(https?:|mailto:)/i.test(url.trim()) ? url.trim() : null;
}

function visitParagraphs(node: Nodes, visit: (paragraph: Paragraph) => void) {
  if (node.type === "paragraph") {
    visit(node);
    return;
  }
  if ("children" in node) node.children.forEach((child) => visitParagraphs(child as Nodes, visit));
}

const MARKER = Symbol("spoiler marker");
type Token = PhrasingContent | typeof MARKER;

function withSpoilers(children: PhrasingContent[]): PhrasingContent[] {
  const tokens: Token[] = [];
  for (const child of children) {
    if (child.type === "text") {
      child.value.split("||").forEach((part, index) => {
        if (index > 0) tokens.push(MARKER);
        if (part) tokens.push({ type: "text", value: part });
      });
    } else if (child.type === "emphasis" || child.type === "strong" || child.type === "delete" || child.type === "link") {
      tokens.push({ ...child, children: withSpoilers(child.children) } as PhrasingContent);
    } else {
      tokens.push(child);
    }
  }

  const result: PhrasingContent[] = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]!;
    if (token !== MARKER) {
      result.push(token);
      continue;
    }
    const close = tokens.indexOf(MARKER, index + 1);
    // As on the web, a spoiler needs something between its markers.
    if (close > index + 1) {
      result.push({ type: "spoiler", children: mergeText(tokens.slice(index + 1, close) as PhrasingContent[]) });
      index = close;
    } else {
      result.push({ type: "text", value: "||" });
    }
  }
  return mergeText(result);
}

function mergeText(nodes: PhrasingContent[]) {
  const merged: PhrasingContent[] = [];
  for (const node of nodes) {
    const last = merged[merged.length - 1];
    if (node.type === "text" && last?.type === "text") {
      merged[merged.length - 1] = { type: "text", value: (last as Text).value + node.value };
    } else {
      merged.push(node);
    }
  }
  return merged;
}
