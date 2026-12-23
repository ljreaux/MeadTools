import { scanOrigins } from "@/brews/brew-qr-logic";
import { apiBaseUrl, publicWebOrigin } from "@/config/api";
import { appLinkTarget } from "@/linking/app-links";
import {
  parseRecipeDraftLink,
  recipeDraftRoute
} from "@/recipes/recipe-draft-link";

// The MeadTools website the app uses, plus meadtools.com.
const origins = scanOrigins(publicWebOrigin, apiBaseUrl);

/**
 * Turns links that open the app into app routes. Recipe draft links from
 * MeadTools chat and MCP go to the draft screen (the draft travels in the
 * fragment, which routes never see). MeadTools website links (Universal
 * Links and App Links) open the matching screen, or the app's start for
 * pages it has no screen for. Every other link opens as usual.
 */
export function redirectSystemPath({
  path
}: {
  path: string;
  initial: boolean;
}) {
  try {
    const draft = parseRecipeDraftLink(path);
    if (draft) return recipeDraftRoute(draft);
    const target = appLinkTarget(path, origins);
    if (target.kind === "route") return target.route;
    if (target.kind === "unsupported") return "/";
    return path;
  } catch {
    return path;
  }
}
