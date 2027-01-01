import { MeadToolsApiError } from "@meadtools/api-client";

/** Which message a failed Apple sign-in shows. */
export function appleSignInErrorKey(error: unknown) {
  if (error instanceof MeadToolsApiError) {
    const message = (error.body as { error?: unknown } | null)?.error;
    if (error.status === 400 && message === "Apple did not share an email address") {
      return "mobileAuth.appleNoEmail";
    }
    if (error.status === 409) return "mobileAuth.appleLinkedElsewhere";
  }
  return "mobileAuth.appleError";
}
