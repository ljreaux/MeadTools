import { MeadToolsApiError } from "@meadtools/api-client";

/**
 * How a page shows a request that failed. Loaded data stays readable when a
 * refresh fails, such as offline; it is hidden only when the server says this
 * account can no longer read it.
 */
export function loadState({
  data,
  error
}: {
  data: unknown;
  error: unknown;
}): "ok" | "stale" | "failed" {
  if (!error) return "ok";
  const refused =
    error instanceof MeadToolsApiError &&
    (error.status === 401 || error.status === 403);
  return data === undefined || refused ? "failed" : "stale";
}
