import {
  projectBrewTimeline,
  type BrewTimelineItem,
  type BrewViewEntry
} from "@meadtools/brew-domain";

import type { BrewEntryOutboxRecord } from "./entry-outbox-record";
import { stageAt } from "./stage-change";

export type DeliveryTone = "pending" | "warning" | "error" | "success";

/** Translation key suffix under `mobileBrews.delivery.status`. */
export type DeliveryMessage =
  | "pending"
  | "sending"
  | "retryNetwork"
  | "retryServer"
  | "authRequired"
  | "rejected"
  | "notFound"
  | "conflict"
  | "forbidden"
  | "unconfirmed"
  | "stageConflict"
  | "synced";

export type DeliveryPresentation = {
  message: DeliveryMessage;
  tone: DeliveryTone;
  /** An upload is in flight; show progress and no actions. */
  busy: boolean;
  canRetry: boolean;
  canDiscard: boolean;
};

const TERMINAL_MESSAGES: Record<string, DeliveryMessage> = {
  validation: "rejected",
  not_found: "notFound",
  conflict: "conflict",
  forbidden: "forbidden",
  contract: "unconfirmed",
  stage_conflict: "stageConflict"
};

/**
 * Maps an outbox record to an honest, actionable delivery state. When the
 * outbox is offline (another entry just failed to reach the server), entries
 * still waiting behind it are blocked by the same connection, so they say so.
 */
export function presentDelivery(
  record: BrewEntryOutboxRecord,
  context: { offline: boolean } = { offline: false }
): DeliveryPresentation {
  const { status, error } = record.delivery;

  switch (status) {
    case "pending":
      return context.offline
        ? {
            message: "retryNetwork",
            tone: "warning",
            busy: false,
            canRetry: true,
            canDiscard: true
          }
        : {
            message: "pending",
            tone: "pending",
            busy: false,
            canRetry: false,
            canDiscard: true
          };
    case "sending":
      return {
        message: "sending",
        tone: "pending",
        busy: true,
        canRetry: false,
        canDiscard: false
      };
    case "retryable_failure":
      return {
        message: error?.kind === "server" ? "retryServer" : "retryNetwork",
        tone: "warning",
        busy: false,
        canRetry: true,
        canDiscard: true
      };
    case "auth_required":
      return {
        message: "authRequired",
        tone: "warning",
        busy: false,
        canRetry: true,
        canDiscard: true
      };
    case "terminal_failure":
      return {
        message: TERMINAL_MESSAGES[error?.kind ?? ""] ?? "rejected",
        tone: "error",
        busy: false,
        // Retrying a stale stage change would conflict again; it needs review.
        canRetry: error?.kind !== "stage_conflict",
        canDiscard: true
      };
    case "synchronized":
      return {
        message: "synced",
        tone: "success",
        busy: false,
        canRetry: false,
        canDiscard: false
      };
  }
}

export type TimelineRow =
  | { kind: "server"; key: string; item: BrewTimelineItem }
  | {
      kind: "local";
      key: string;
      item: BrewTimelineItem;
      record: BrewEntryOutboxRecord;
      delivery: DeliveryPresentation;
    };

/**
 * Projects a queued request through the same shared timeline projection the
 * server rows use, so a local row reads exactly like its eventual server row.
 * Returns null for rows the timeline hides, such as the nutrient basis saved
 * with an OG.
 */
export function projectQueuedEntry(
  record: BrewEntryOutboxRecord,
  stage: BrewTimelineItem["stage"]
): BrewTimelineItem | null {
  const { request } = record;
  const entry: BrewViewEntry<unknown> = {
    id: record.clientEntryId,
    datetime: record.measuredAt,
    type: request.type,
    title: request.title ?? null,
    note: request.note ?? null,
    gravity: request.gravity ?? null,
    temperature: request.temperature ?? null,
    temp_units: request.temp_units ?? null,
    data:
      request.type === "STAGE_CHANGE"
        ? { from: request.expected_stage ?? null, to: request.stage_to ?? null }
        : (request.data ?? null)
  };
  const [item] = projectBrewTimeline({
    entries: [entry],
    entries_by_stage: []
  });
  return item ? { ...item, stage } : null;
}

/**
 * The records to discard when the user discards `record`: the record itself
 * and any hidden rows saved with it (same brew and measurement time), such as
 * an OG's nutrient basis. A hidden row has no timeline row of its own, so it
 * would otherwise be sent alone. Rows already sending or sent are left alone.
 */
export function recordsDiscardedWith(
  record: BrewEntryOutboxRecord,
  records: readonly BrewEntryOutboxRecord[]
): BrewEntryOutboxRecord[] {
  const companions = records.filter(
    (other) =>
      other.clientEntryId !== record.clientEntryId &&
      other.brewId === record.brewId &&
      other.measuredAt === record.measuredAt &&
      other.delivery.status !== "sending" &&
      other.delivery.status !== "synchronized" &&
      projectQueuedEntry(other, null) === null
  );
  return [record, ...companions];
}

function time(value: string) {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : -Infinity;
}

/**
 * Combines the server timeline with this brew's outbox records, newest first.
 * A record whose UUID is already in the server timeline is shown only once,
 * as the server row, so a confirmed entry never appears twice.
 */
export function mergeTimelineWithOutbox(
  serverItems: readonly BrewTimelineItem[],
  records: readonly BrewEntryOutboxRecord[],
  stage: BrewTimelineItem["stage"]
): TimelineRow[] {
  const serverIds = new Set(serverItems.map((item) => item.id));
  const offline = records.some(
    (record) =>
      record.delivery.status === "retryable_failure" &&
      record.delivery.error?.kind === "network"
  );
  const rows: TimelineRow[] = serverItems.map((item) => ({
    kind: "server",
    key: `server:${item.id}`,
    item
  }));

  for (const record of records) {
    if (serverIds.has(record.clientEntryId)) continue;
    const item = projectQueuedEntry(
      record,
      stageAt(record.measuredAt, stage, records)
    );
    if (!item) continue;
    rows.push({
      kind: "local",
      key: `local:${record.clientEntryId}`,
      item,
      record,
      delivery: presentDelivery(record, { offline })
    });
  }

  // Stable for equal times: local rows (appended last) stay after server rows.
  return rows
    .map((row, index) => ({ row, index }))
    .sort(
      (a, b) =>
        time(b.row.item.datetime) - time(a.row.item.datetime) ||
        a.index - b.index
    )
    .map(({ row }) => row);
}

/** Entries that could not be sent yet: offline, signed out or rejected. */
export function unsentCount(rows: readonly TimelineRow[]): number {
  return rows.filter(
    (row) =>
      row.kind === "local" &&
      (row.delivery.tone === "warning" || row.delivery.tone === "error")
  ).length;
}
