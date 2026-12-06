import { parseRecipeDraftLink, recipeDraftRoute } from "@/recipes/recipe-draft-link";

/**
 * Sends recipe draft links from MeadTools chat and MCP to the draft screen.
 * The draft travels in the link's fragment, which routes never see. Every
 * other link opens as usual.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  try {
    const link = parseRecipeDraftLink(path);
    return link ? recipeDraftRoute(link) : path;
  } catch {
    return path;
  }
}
