/**
 * The web comment box's formatting buttons, as text edits: each takes the
 * draft and the selection and returns the new draft with the part to type
 * over selected, the same way the web does.
 */

export type Selection = { start: number; end: number };
export type FormatResult = { text: string; selection: Selection };
export type CommentFormat = "bold" | "italic" | "quote" | "numberedList" | "bulletedList" | "link" | "code" | "spoiler";

/** Words a button inserts when nothing is selected. */
export type FormatPlaceholders = {
  text: string;
  code: string;
  linkText: string;
  item: string;
  quote: string;
  spoiler: string;
};

export const COMMENT_FORMATS: readonly CommentFormat[] = [
  "bold",
  "italic",
  "quote",
  "numberedList",
  "bulletedList",
  "link",
  "code",
  "spoiler"
];

export function formatComment(
  format: CommentFormat,
  text: string,
  selection: Selection,
  placeholders: FormatPlaceholders
): FormatResult {
  const start = Math.max(0, Math.min(selection.start, selection.end, text.length));
  const end = Math.min(text.length, Math.max(selection.start, selection.end));
  const picked = text.slice(start, end);

  const replace = (from: number, to: number, insert: string) => ({
    text: text.slice(0, from) + insert + text.slice(to),
    from,
    to: from + insert.length
  });
  const wrap = (marker: string, placeholder: string): FormatResult => {
    const inner = picked || placeholder;
    const next = replace(start, end, `${marker}${inner}${marker}`);
    return { text: next.text, selection: { start: next.from + marker.length, end: next.to - marker.length } };
  };
  const eachLine = (line: (value: string, index: number) => string): FormatResult => {
    const lineStart = text.lastIndexOf("\n", start - 1) + 1;
    const lineEnd = text.indexOf("\n", end);
    const blockEnd = lineEnd === -1 ? text.length : lineEnd;
    const block = text.slice(lineStart, blockEnd).split("\n").map(line).join("\n");
    const next = replace(lineStart, blockEnd, block);
    return { text: next.text, selection: { start: next.from, end: next.to } };
  };

  switch (format) {
    case "bold":
      return wrap("**", placeholders.text);
    case "italic":
      return wrap("*", placeholders.text);
    case "spoiler":
      return wrap("||", placeholders.spoiler);
    case "code": {
      if (!picked.includes("\n")) return wrap("`", placeholders.text);
      const next = replace(start, end, "```\n" + picked + "\n```");
      return { text: next.text, selection: { start: next.from + 4, end: next.from + 4 + picked.length } };
    }
    case "link": {
      const label = picked || placeholders.linkText;
      const next = replace(start, end, `[${label}](https://)`);
      const urlStart = next.from + label.length + 3;
      return { text: next.text, selection: { start: urlStart, end: urlStart + "https://".length } };
    }
    case "numberedList":
      return eachLine((line, index) => `${index + 1}. ${line || placeholders.item}`);
    case "bulletedList":
      return eachLine((line) => `- ${line || placeholders.item}`);
    case "quote":
      return eachLine((line) => (line.startsWith("> ") ? line : `> ${line || placeholders.quote}`));
  }
}
