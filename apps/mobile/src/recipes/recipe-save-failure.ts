import { MeadToolsApiError } from "@meadtools/api-client";

import { isConnectionError } from "@/api/errors";

/** Why a recipe save failed, for the message shown with the kept draft. */
export type RecipeSaveFailure = "offline" | "session" | "missing" | "failed";

export function recipeSaveFailure(error: unknown): RecipeSaveFailure {
  if (isConnectionError(error)) return "offline";
  if (error instanceof MeadToolsApiError) {
    if (error.status === 401) return "session";
    // The recipe was deleted, or belongs to another account now.
    if (error.status === 403 || error.status === 404) return "missing";
  }
  return "failed";
}

/** The message key for a failure; each says the draft is still on the device. */
export const recipeSaveFailureKey = (failure: RecipeSaveFailure) => `mobileRecipes.save.errors.${failure}` as const;
