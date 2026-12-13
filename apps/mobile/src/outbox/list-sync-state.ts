import type { BrewEntryOutboxRecord } from "./entry-outbox-record";

/** What a brew's row in the list says about its queued entries. */
export type BrewListSyncState = {
  /** A key under `mobileBrews`. */
  message: "delivery.status.pending" | "delivery.status.sending" | "delivery.status.authRequired" | "listSyncFailed";
  tone: "pending" | "warning" | "error";
};

/**
 * Sums up one brew's outbox records for its list row: the state that most
 * needs attention, or null once everything has synced. Rows only say where
 * to look; the brew's timeline gives each entry's own state and actions.
 */
export function brewListSyncState(records: readonly BrewEntryOutboxRecord[]): BrewListSyncState | null {
  const statuses = new Set(records.map((record) => record.delivery.status));
  if (statuses.has("terminal_failure")) return { message: "listSyncFailed", tone: "error" };
  if (statuses.has("auth_required")) return { message: "delivery.status.authRequired", tone: "warning" };
  if (statuses.has("sending")) return { message: "delivery.status.sending", tone: "pending" };
  if (statuses.has("pending") || statuses.has("retryable_failure")) {
    return { message: "delivery.status.pending", tone: "pending" };
  }
  return null;
}

/** Groups outbox records by brew, keeping each brew's records oldest first. */
export function outboxRecordsByBrew(
  records: readonly BrewEntryOutboxRecord[]
): ReadonlyMap<string, readonly BrewEntryOutboxRecord[]> {
  const byBrew = new Map<string, BrewEntryOutboxRecord[]>();
  for (const record of records) {
    const list = byBrew.get(record.brewId);
    if (list) list.push(record);
    else byBrew.set(record.brewId, [record]);
  }
  return byBrew;
}
