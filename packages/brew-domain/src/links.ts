/** The application supplies its configured public base URL, never the request host. */
export function brewQrUrl(brewId: string, publicBaseUrl: string): string {
  const id = brewLinkId(brewId);
  const base = new URL(publicBaseUrl);
  if (!["http:", "https:"].includes(base.protocol) || base.username || base.password ||
      base.pathname !== "/" || base.search || base.hash) {
    throw new TypeError("Invalid public base URL");
  }
  return `${base.origin}/brews/${id}`;
}

function brewLinkId(brewId: string): string {
  if (!isBrewLinkId(brewId)) {
    throw new TypeError("Invalid brew ID");
  }
  return brewId;
}

/** Brew IDs are UUID database keys; reject malformed keys before querying. */
export function isBrewLinkId(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
}

const APP_SCHEMES = new Set(["meadtools:", "com.meadtools.mobile:"]);
// Printed codes (/brews/id) and the pages they lead to, with or without a locale.
const BREW_PATH = /^\/(?:(?:en|de)\/)?(?:account\/|recipes\/[1-9][0-9]*\/)?brews\/([^/]+)\/?$/i;

/**
 * The brew ID in a scanned MeadTools link, or null. Web links count only on
 * the given origins (for example https://meadtools.com and the server the
 * app uses); app links use the MeadTools app schemes. Query strings and
 * fragments are ignored; anything else is not a brew link.
 */
export function parseBrewLink(value: string, origins: readonly string[]): string | null {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  let path: string;
  if (APP_SCHEMES.has(url.protocol)) {
    // meadtools://brews/<id> parses "brews" as the host.
    path = `/${url.host}${url.pathname}`;
  } else {
    if (url.username || url.password) return null;
    const allowed = origins.some((origin) => {
      try {
        return new URL(origin).origin === url.origin;
      } catch {
        return false;
      }
    });
    if (!allowed) return null;
    path = url.pathname;
  }
  const id = BREW_PATH.exec(path)?.[1];
  return id && isBrewLinkId(id) ? id.toLowerCase() : null;
}

/** Public destinations are temporary redirects; private/deleted IDs use owner access. */
export function brewLinkDestination(brewId: string, publicRecipeId: number | null, locale = "en"): string {
  const id = brewLinkId(brewId);
  const prefix = locale === "de" ? "/de" : "";
  return publicRecipeId !== null && Number.isSafeInteger(publicRecipeId) && publicRecipeId > 0
    ? `${prefix}/recipes/${publicRecipeId}/brews/${id}`
    : `${prefix}/account/brews/${id}`;
}
