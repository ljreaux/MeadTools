import { MeadToolsApiError } from "@meadtools/api-client";
import { brewContainerErrorResponseSchema } from "@meadtools/api-contract/inventory";

/** The web's equipment message for a failed container save. */
export function containerErrorKey(error: unknown) {
  if (error instanceof MeadToolsApiError) {
    const parsed = brewContainerErrorResponseSchema.safeParse(error.body);
    // ENTRY_MISMATCH means the request itself was wrong; the generic message fits.
    if (parsed.success && parsed.data.code !== "ENTRY_MISMATCH") return `equipment.errors.${parsed.data.code}`;
  }
  return "equipment.errors.FAILED";
}
