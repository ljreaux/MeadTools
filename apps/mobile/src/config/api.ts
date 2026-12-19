import { defaultLocale, supportedLocales } from "@meadtools/i18n";

const DEFAULT_API_BASE_URL = "https://meadtools.com";

export function resolveApiBaseUrl(
  configuredUrl = process.env.EXPO_PUBLIC_MEADTOOLS_API_URL,
  platform = process.env.EXPO_OS
) {
  const candidate = configuredUrl?.trim() || DEFAULT_API_BASE_URL;
  const url = new URL(candidate);

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("MeadTools API URL must use HTTP or HTTPS");
  }

  if (platform === "android" && url.hostname === "localhost") {
    url.hostname = "10.0.2.2";
  }

  return url.toString().replace(/\/+$/, "");
}

export const apiBaseUrl = resolveApiBaseUrl();

/**
 * The website origin as people see it: the configured server without the
 * Android emulator's localhost rewrite. Brew QR codes use it, matching the
 * web's public base URL for the same server.
 */
export function resolvePublicWebOrigin(configuredUrl = process.env.EXPO_PUBLIC_MEADTOOLS_API_URL) {
  return new URL(resolveApiBaseUrl(configuredUrl, "web")).origin;
}

export const publicWebOrigin = resolvePublicWebOrigin();

/** A MeadTools web page on the same server the app talks to. */
export function webPageUrl(path: string, baseUrl = apiBaseUrl) {
  return `${baseUrl}${path.startsWith("/") ? path : `/${path}`}`;
}

/**
 * A MeadTools web page in the app's language. The website serves its default
 * language without a prefix and the others under one, such as /de/reset.
 * An unsupported language gets the default page.
 */
export function localizedWebPageUrl(path: string, language: string | undefined, baseUrl = apiBaseUrl) {
  const code = language?.split(/[-_]/)[0]?.toLowerCase();
  const locale = supportedLocales.find((candidate) => candidate === code);
  const page = path.startsWith("/") ? path : `/${path}`;
  return webPageUrl(locale && locale !== defaultLocale ? `/${locale}${page}` : page, baseUrl);
}
