import assert from "node:assert/strict";
import test from "node:test";

import { entryPayload } from "@meadtools/brew-domain/entry-payload";

import {
  createOutboxRecord,
  withDelivery,
  type BrewEntryOutboxRecord,
  type OutboxDelivery
} from "../src/outbox/entry-outbox-record";
import { brewListSyncState, outboxRecordsByBrew } from "../src/outbox/list-sync-state";

const ACCOUNT = { userId: 1, apiOrigin: "https://meadtools.example" };

function record(id: number, brewId: string, delivery: Partial<OutboxDelivery> = {}): BrewEntryOutboxRecord {
  const measuredAt = `2026-11-08T1${id}:00:00.000Z`;
  const base = createOutboxRecord({
    account: ACCOUNT,
    input: {
      brewId,
      payload: { ...entryPayload.gravity(1.02, "Queued", { datetime: measuredAt }), datetime: measuredAt }
    },
    clientEntryId: `00000000-0000-4000-8000-${String(id).padStart(12, "0")}`,
    now: Date.parse("2026-11-08T12:00:00.000Z")
  });
  return withDelivery(base, delivery);
}

test("a brew with nothing queued or only synced entries shows no sync state", () => {
  assert.equal(brewListSyncState([]), null);
  assert.equal(brewListSyncState([record(1, "a", { status: "synchronized" })]), null);
});

test("waiting and retrying entries read as waiting to sync", () => {
  assert.deepEqual(brewListSyncState([record(1, "a")]), { message: "delivery.status.pending", tone: "pending" });
  assert.deepEqual(
    brewListSyncState([record(1, "a", { status: "retryable_failure", error: { kind: "network", status: null } })]),
    { message: "delivery.status.pending", tone: "pending" }
  );
});

test("the state that most needs attention wins", () => {
  const pending = record(1, "a");
  const sending = record(2, "a", { status: "sending" });
  const auth = record(3, "a", { status: "auth_required", error: { kind: "auth", status: 401 } });
  const failed = record(4, "a", { status: "terminal_failure", error: { kind: "validation", status: 422 } });
  assert.equal(brewListSyncState([pending, sending])?.message, "delivery.status.sending");
  assert.equal(brewListSyncState([pending, sending, auth])?.message, "delivery.status.authRequired");
  assert.deepEqual(brewListSyncState([pending, sending, auth, failed]), { message: "listSyncFailed", tone: "error" });
});

test("records are grouped by brew in their original order", () => {
  const a1 = record(1, "a");
  const b1 = record(2, "b");
  const a2 = record(3, "a");
  const grouped = outboxRecordsByBrew([a1, b1, a2]);
  assert.deepEqual(grouped.get("a"), [a1, a2]);
  assert.deepEqual(grouped.get("b"), [b1]);
  assert.equal(grouped.get("c"), undefined);
});
