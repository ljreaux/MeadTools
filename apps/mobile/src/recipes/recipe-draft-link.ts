import { MAX_DRAFT_TOKEN_LENGTH } from "@meadtools/recipe-workflows/draft-handoff";

/** A recipe draft builder link, as MeadTools chat and MCP make them. */
export type RecipeDraftLink =
  /** `…/recipe-draft#mcp-<id>`: a draft kept on the server for its account. */
  | { kind: "mcp"; id: string }
  /** `…/recipe-draft#<token>`: the whole draft in the link. */
  | { kind: "token"; token: string }
  /** A draft link whose draft part cannot be a draft. */
  | { kind: "invalid" };

const MCP_PREFIX = "mcp-";
const MCP_DRAFT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const TOKEN = /^[A-Za-z0-9_-]+$/;
const LOCALE = /^[a-z]{2}(?:-[A-Za-z]{2,4})?$/;

/**
 * Reads a recipe draft link: the website's `/recipe-draft` page (with or
 * without a language prefix) or the app's `meadtools://recipe-draft`, with the
 * draft in the fragment. Any other link is not a draft link (null).
 */
export function parseRecipeDraftLink(url: string): RecipeDraftLink | null {
  const hashIndex = url.indexOf("#");
  const base = (hashIndex === -1 ? url : url.slice(0, hashIndex)).split("?")[0]!;
  let parsed: URL;
  try {
    parsed = new URL(base);
  } catch {
    return null;
  }
  const web = parsed.protocol === "https:" || parsed.protocol === "http:";
  // In `meadtools://recipe-draft` the page is the host.
  const segments = `${web ? "" : parsed.host}/${parsed.pathname}`.split("/").filter(Boolean);
  const page = segments.at(-1);
  if (page !== "recipe-draft" || segments.length > 2 || (segments.length === 2 && !LOCALE.test(segments[0]!))) {
    return null;
  }

  const fragment = hashIndex === -1 ? "" : url.slice(hashIndex + 1);
  if (fragment.startsWith(MCP_PREFIX)) return checkedDraftLink({ mcp: fragment.slice(MCP_PREFIX.length) });
  return checkedDraftLink({ token: fragment });
}

/** The draft link the draft screen was opened with, checked again. */
export function checkedDraftLink(params: { mcp?: string; token?: string }): RecipeDraftLink {
  if (params.mcp !== undefined) {
    return MCP_DRAFT_ID.test(params.mcp) ? { kind: "mcp", id: params.mcp } : { kind: "invalid" };
  }
  const token = params.token ?? "";
  return token && token.length <= MAX_DRAFT_TOKEN_LENGTH && TOKEN.test(token)
    ? { kind: "token", token }
    : { kind: "invalid" };
}

/** The app route that opens a draft link. */
export function recipeDraftRoute(link: RecipeDraftLink) {
  const [name, value] =
    link.kind === "mcp" ? ["mcp", link.id] : link.kind === "token" ? ["token", link.token] : ["invalid", "1"];
  return `/recipes/draft?${name}=${encodeURIComponent(value)}`;
}

/**
 * Where the app keeps a draft's edits on the device: one place per MCP draft,
 * or per link for a draft carried in its link.
 */
export async function recipeDraftKey(
  link: Exclude<RecipeDraftLink, { kind: "invalid" }>,
  digest: (text: string) => Promise<string>
) {
  return link.kind === "mcp" ? `mcp-${link.id}` : `link-${(await digest(link.token)).slice(0, 40)}`;
}
