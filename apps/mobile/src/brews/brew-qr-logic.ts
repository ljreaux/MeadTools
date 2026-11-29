import { MeadToolsApiError } from "@meadtools/api-client";
import { brewQrUrl, parseBrewLink } from "@meadtools/brew-domain/links";

import { isConnectionError } from "@/api/errors";

/** Web origins whose brew links the scanner accepts: production plus the server the app uses. */
export function scanOrigins(publicWebOrigin: string, apiBaseUrl: string) {
  return [...new Set(["https://meadtools.com", "https://www.meadtools.com", publicWebOrigin, new URL(apiBaseUrl).origin])];
}

export type ScanResult =
  | { kind: "brew"; id: string; webUrl: string }
  | { kind: "other" };

/**
 * What a scanned code is. Brew links keep a website address for brews the
 * account cannot open in the app: the scanned web link itself, or the
 * printed-code address for app links.
 */
export function readScan(data: string, origins: readonly string[], publicWebOrigin: string): ScanResult {
  const id = parseBrewLink(data, origins);
  if (!id) return { kind: "other" };
  const scanned = data.trim();
  const webUrl = /^https?:\/\//i.test(scanned) ? scanned : brewQrUrl(id, publicWebOrigin);
  return { kind: "brew", id, webUrl };
}

/**
 * Why a scanned brew could not be opened. The owner endpoints answer 404 for
 * brews in other accounts and for deleted ones, without saying which.
 */
export function scanFailure(error: unknown): "notOwned" | "offline" | "failed" {
  if (error instanceof MeadToolsApiError && (error.status === 403 || error.status === 404)) return "notOwned";
  if (isConnectionError(error)) return "offline";
  return "failed";
}
