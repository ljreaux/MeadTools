/**
 * Keeps personal data out of crash reports. Sentry gets the error, its stack,
 * the app and device versions, and a short trail of what the app did. It never
 * gets email addresses, tokens, query strings, screen text or console output,
 * and no user is attached. Record any change here in the privacy section of
 * docs/developer/mobile-crash-reports.md: the store privacy forms follow it.
 */

type Breadcrumb = {
  category?: string;
  message?: string;
  data?: Record<string, unknown>;
};

type ExceptionValue = { value?: string };

type ScrubbableEvent = {
  message?: string;
  user?: unknown;
  request?: unknown;
  server_name?: string;
  exception?: { values?: ExceptionValue[] };
  breadcrumbs?: Breadcrumb[];
  contexts?: Record<string, Record<string, unknown> | undefined>;
};

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const BEARER = /\b(Bearer|Token)\s+[A-Za-z0-9._~+/=-]+/gi;
const JWT = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*/g;
// The query and fragment of a URL: everything from ? or # to the next space,
// quote or bracket.
const URL_TAIL = /(https?:\/\/[^\s?#"'<>()]+)[?#][^\s"'<>()]*/gi;

/** Removes emails, tokens and URL query strings from free text. */
export function redactText(text: string): string {
  return text
    .replace(URL_TAIL, "$1")
    .replace(JWT, "[token]")
    .replace(BEARER, "$1 [token]")
    .replace(EMAIL, "[email]");
}

/** A URL without its query string, fragment or credentials. */
export function redactUrl(url: string): string {
  const withoutTail = url.split(/[?#]/)[0] ?? "";
  return redactText(withoutTail.replace(/\/\/[^/@\s]+@/, "//"));
}

// Console output can echo anything the app logged; touches carry
// accessibility labels, which include brew and recipe names.
const DROPPED_CATEGORIES = new Set([
  "console",
  "touch",
  "ui.click",
  "ui.input"
]);
const HTTP_CATEGORIES = new Set(["xhr", "fetch", "http"]);
const KEPT_HTTP_DATA = ["method", "status_code"];

/** Returns the breadcrumb with personal data removed, or null to drop it. */
export function scrubBreadcrumb<T extends Breadcrumb>(breadcrumb: T): T | null {
  const category = breadcrumb.category ?? "";
  if (DROPPED_CATEGORIES.has(category)) return null;

  const scrubbed: T = { ...breadcrumb };
  if (typeof scrubbed.message === "string") {
    scrubbed.message = redactText(scrubbed.message);
  }

  if (scrubbed.data) {
    if (HTTP_CATEGORIES.has(category)) {
      // Keep the method, the status and the path; never bodies or headers.
      const data: Record<string, unknown> = {};
      for (const key of KEPT_HTTP_DATA) {
        if (key in scrubbed.data) data[key] = scrubbed.data[key];
      }
      if (typeof scrubbed.data.url === "string")
        data.url = redactUrl(scrubbed.data.url);
      scrubbed.data = data;
    } else {
      // Route params can carry typed text, so navigation keeps paths only.
      const clean = category === "navigation" ? redactUrl : redactText;
      const data: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(scrubbed.data)) {
        data[key] = typeof value === "string" ? clean(value) : value;
      }
      scrubbed.data = data;
    }
  }

  return scrubbed;
}

/** Removes personal data from an event before it leaves the device. */
export function scrubEvent<T extends ScrubbableEvent>(event: T): T {
  const scrubbed: T = { ...event };
  delete scrubbed.user;
  delete scrubbed.request;
  delete scrubbed.server_name;

  if (typeof scrubbed.message === "string") {
    scrubbed.message = redactText(scrubbed.message);
  }

  if (scrubbed.exception?.values) {
    scrubbed.exception = {
      ...scrubbed.exception,
      values: scrubbed.exception.values.map((value) =>
        typeof value.value === "string"
          ? { ...value, value: redactText(value.value) }
          : value
      )
    };
  }

  if (scrubbed.breadcrumbs) {
    scrubbed.breadcrumbs = scrubbed.breadcrumbs
      .map((breadcrumb) => scrubBreadcrumb(breadcrumb))
      .filter((breadcrumb): breadcrumb is Breadcrumb => breadcrumb !== null);
  }

  const device = scrubbed.contexts?.device;
  if (device && "name" in device) {
    // The device name is often the owner's name ("Alex's iPhone").
    const { name: _name, ...rest } = device;
    scrubbed.contexts = { ...scrubbed.contexts, device: rest };
  }

  return scrubbed;
}
