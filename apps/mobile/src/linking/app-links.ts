import { isBrewLinkId } from "@meadtools/brew-domain/links";
import { supportedLocales } from "@meadtools/i18n";

/**
 * Website pages MeadTools Mobile opens, by path without the language prefix.
 * Keep in step with the web's iOS link list (apps/web/lib/app-links.ts) and
 * the Android intent filters in app.config.ts. Recipe drafts are handled
 * separately, because their draft is in the link's fragment.
 */
const ROUTES: {
  pattern: RegExp;
  route: (match: RegExpExecArray) => string | null;
}[] = [
  // Printed brew QR codes and the owner's brew page.
  {
    pattern: /^\/(?:account\/)?brews\/([^/]+)$/,
    route: ([, id]) => (isBrewLinkId(id) ? `/brews/${id!.toLowerCase()}` : null)
  },
  // A public brew on its recipe.
  {
    pattern: /^\/recipes\/([1-9][0-9]*)\/brews\/([^/]+)$/,
    route: ([, recipeId, brewId]) =>
      isBrewLinkId(brewId)
        ? `/recipes/${recipeId}/brews/${brewId!.toLowerCase()}`
        : null
  },
  {
    pattern: /^\/recipes\/([1-9][0-9]*)$/,
    route: ([, recipeId]) => `/recipes/${recipeId}`
  }
];

const LOCALE_PREFIX = new RegExp(
  `^/(?:${supportedLocales.join("|")})(?=/)`,
  "i"
);

export type AppLinkTarget =
  /** A MeadTools page the app has a screen for. */
  | { kind: "route"; route: string }
  /** A MeadTools page the app has no screen for: show the app's start. */
  | { kind: "unsupported" }
  /** Not a MeadTools website link. */
  | { kind: "other" };

/**
 * Where a tapped website link opens in the app. Only links on the given
 * origins (the MeadTools website the app uses) count; query strings and
 * fragments are ignored.
 */
export function appLinkTarget(
  url: string,
  origins: readonly string[]
): AppLinkTarget {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { kind: "other" };
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:")
    return { kind: "other" };
  if (parsed.username || parsed.password) return { kind: "other" };
  const ours = origins.some((origin) => {
    try {
      return new URL(origin).origin === parsed.origin;
    } catch {
      return false;
    }
  });
  if (!ours) return { kind: "other" };

  const path =
    parsed.pathname.replace(LOCALE_PREFIX, "").replace(/\/+$/, "") || "/";
  for (const { pattern, route } of ROUTES) {
    const match = pattern.exec(path);
    if (match) {
      const target = route(match);
      return target
        ? { kind: "route", route: target }
        : { kind: "unsupported" };
    }
  }
  return { kind: "unsupported" };
}

/** The browser for a Custom Tab: the preferred one, else the default, else any; never this app. */
export function customTabsBrowser(
  browsers: {
    preferredBrowserPackage?: string;
    defaultBrowserPackage?: string;
    browserPackages: string[];
  },
  appPackage: string | null
) {
  const candidates = [
    browsers.preferredBrowserPackage,
    browsers.defaultBrowserPackage,
    ...browsers.browserPackages
  ];
  return candidates.find(
    (candidate): candidate is string =>
      Boolean(candidate) && candidate !== appPackage
  );
}
