import assert from "node:assert/strict";
import test from "node:test";

import type { BrewTimelineItem } from "@meadtools/brew-domain";
import { entryPayload } from "@meadtools/brew-domain/entry-payload";
import { originalGravityEntries } from "@meadtools/brew-domain/original-gravity";

import {
  createOutboxRecord,
  withDelivery,
  type OutboxDelivery,
  type BrewEntryOutboxRecord
} from "../src/outbox/entry-outbox-record";
import {
  mergeTimelineWithOutbox,
  presentDelivery,
  recordsDiscardedWith,
  unsentCount
} from "../src/outbox/timeline-delivery";

const ACCOUNT = { userId: 1, apiOrigin: "https://meadtools.example" };

function record(
  id: number,
  measuredAt: string,
  delivery: Partial<OutboxDelivery> = {}
): BrewEntryOutboxRecord {
  const base = createOutboxRecord({
    account: ACCOUNT,
    input: {
      brewId: "brew-1",
      payload: {
        ...entryPayload.gravity(1.02, "Queued", { datetime: measuredAt }),
        datetime: measuredAt
      }
    },
    clientEntryId: `00000000-0000-4000-8000-${String(id).padStart(12, "0")}`,
    now: Date.parse("2026-11-08T12:00:00.000Z")
  });
  return withDelivery(base, delivery);
}

function serverItem(id: string, datetime: string): BrewTimelineItem {
  return {
    id,
    datetime,
    type: "NOTE",
    title: "Note",
    note: "Server",
    stage: "PRIMARY",
    detail: null
  };
}

test("each delivery state has an honest message and the right actions", () => {
  const cases: Array<
    [Partial<OutboxDelivery>, ReturnType<typeof presentDelivery>]
  > = [
    [
      { status: "pending" },
      {
        message: "pending",
        tone: "pending",
        busy: false,
        canRetry: false,
        canDiscard: true
      }
    ],
    [
      { status: "sending" },
      {
        message: "sending",
        tone: "pending",
        busy: true,
        canRetry: false,
        canDiscard: false
      }
    ],
    [
      { status: "retryable_failure", error: { kind: "network", status: null } },
      {
        message: "retryNetwork",
        tone: "warning",
        busy: false,
        canRetry: true,
        canDiscard: true
      }
    ],
    [
      { status: "retryable_failure", error: { kind: "server", status: 503 } },
      {
        message: "retryServer",
        tone: "warning",
        busy: false,
        canRetry: true,
        canDiscard: true
      }
    ],
    [
      { status: "auth_required", error: { kind: "auth", status: 401 } },
      {
        message: "authRequired",
        tone: "warning",
        busy: false,
        canRetry: true,
        canDiscard: true
      }
    ],
    [
      {
        status: "terminal_failure",
        error: { kind: "validation", status: 400 }
      },
      {
        message: "rejected",
        tone: "error",
        busy: false,
        canRetry: true,
        canDiscard: true
      }
    ],
    [
      { status: "terminal_failure", error: { kind: "not_found", status: 404 } },
      {
        message: "notFound",
        tone: "error",
        busy: false,
        canRetry: true,
        canDiscard: true
      }
    ],
    [
      { status: "terminal_failure", error: { kind: "conflict", status: 409 } },
      {
        message: "conflict",
        tone: "error",
        busy: false,
        canRetry: true,
        canDiscard: true
      }
    ],
    [
      { status: "terminal_failure", error: { kind: "forbidden", status: 403 } },
      {
        message: "forbidden",
        tone: "error",
        busy: false,
        canRetry: true,
        canDiscard: true
      }
    ],
    [
      { status: "terminal_failure", error: { kind: "contract", status: null } },
      {
        message: "unconfirmed",
        tone: "error",
        busy: false,
        canRetry: true,
        canDiscard: true
      }
    ],
    [
      { status: "synchronized" },
      {
        message: "synced",
        tone: "success",
        busy: false,
        canRetry: false,
        canDiscard: false
      }
    ]
  ];

  for (const [delivery, expected] of cases) {
    assert.deepEqual(
      presentDelivery(record(1, "2026-11-08T10:00:00.000Z", delivery)),
      expected
    );
  }
});

test("queued readings appear in the timeline newest first with their measurement time", () => {
  const rows = mergeTimelineWithOutbox(
    [
      serverItem("server-a", "2026-11-08T11:00:00.000Z"),
      serverItem("server-b", "2026-11-08T08:00:00.000Z")
    ],
    [
      record(1, "2026-11-08T09:00:00.000Z"),
      record(2, "2026-11-08T12:30:00.000Z", { status: "sending" })
    ],
    "SECONDARY"
  );

  assert.deepEqual(
    rows.map((row) => row.key),
    [
      "local:00000000-0000-4000-8000-000000000002",
      "server:server-a",
      "local:00000000-0000-4000-8000-000000000001",
      "server:server-b"
    ]
  );
  const local = rows[0];
  assert.equal(local.kind, "local");
  if (local.kind !== "local") return;
  assert.equal(local.item.datetime, "2026-11-08T12:30:00.000Z");
  assert.equal(local.item.stage, "SECONDARY");
  assert.deepEqual(local.item.detail, {
    kind: "gravity",
    value: 1.02,
    role: "GENERAL"
  });
  assert.equal(local.item.note, "Queued");
  assert.equal(local.delivery.message, "sending");
});

test("pending → synchronized never shows the reading twice", () => {
  const pending = record(1, "2026-11-08T09:00:00.000Z");
  const before = mergeTimelineWithOutbox([], [pending], "PRIMARY");
  assert.deepEqual(
    before.map((row) => row.kind),
    ["local"]
  );

  // The server timeline now contains the same UUID while the record is still
  // retained as synchronized (or even stale pending): only the server row shows.
  const serverCopy = {
    ...serverItem(pending.clientEntryId, pending.measuredAt),
    type: "GRAVITY" as const
  };
  for (const status of [
    "synchronized",
    "pending",
    "retryable_failure"
  ] as const) {
    const after = mergeTimelineWithOutbox(
      [serverCopy],
      [withDelivery(pending, { status })],
      "PRIMARY"
    );
    assert.deepEqual(
      after.map((row) => row.key),
      [`server:${pending.clientEntryId}`]
    );
  }
});

test("a confirmed record missing from the server view is shown as synchronized", () => {
  const rows = mergeTimelineWithOutbox(
    [],
    [record(1, "2026-11-08T09:00:00.000Z", { status: "synchronized" })],
    null
  );
  assert.equal(rows[0].kind, "local");
  if (rows[0].kind !== "local") return;
  assert.equal(rows[0].delivery.message, "synced");
});

test("failed rows keep their recovery actions", () => {
  const rows = mergeTimelineWithOutbox(
    [],
    [
      record(1, "2026-11-08T09:00:00.000Z", {
        status: "terminal_failure",
        error: { kind: "not_found", status: 404 }
      })
    ],
    null
  );
  assert.equal(rows[0].kind, "local");
  if (rows[0].kind !== "local") return;
  assert.equal(rows[0].delivery.canRetry, true);
  assert.equal(rows[0].delivery.canDiscard, true);
  assert.equal(rows[0].delivery.tone, "error");
});

test("only entries that could not be sent are counted as unsent", () => {
  const rows = mergeTimelineWithOutbox(
    [],
    [
      record(1, "2026-11-08T09:00:00.000Z", {
        status: "retryable_failure",
        error: { kind: "server", status: 503 }
      }),
      record(2, "2026-11-08T09:05:00.000Z", {
        status: "terminal_failure",
        error: { kind: "stage_conflict", status: 409 }
      }),
      record(3, "2026-11-08T09:10:00.000Z")
    ],
    null
  );
  assert.equal(unsentCount(rows), 2);
});

test("entries waiting behind an offline failure say they are offline", () => {
  const rows = mergeTimelineWithOutbox(
    [],
    [
      record(1, "2026-11-08T09:00:00.000Z", {
        status: "retryable_failure",
        error: { kind: "network", status: null }
      }),
      record(2, "2026-11-08T09:05:00.000Z")
    ],
    null
  );
  const waiting = rows.find((row) => row.key.endsWith("000000000002"));
  assert.equal(waiting?.kind, "local");
  if (waiting?.kind !== "local") return;
  assert.equal(waiting.delivery.message, "retryNetwork");
  assert.equal(waiting.delivery.tone, "warning");

  // A server outage does not make other entries "offline".
  const outage = mergeTimelineWithOutbox(
    [],
    [
      record(1, "2026-11-08T09:00:00.000Z", {
        status: "retryable_failure",
        error: { kind: "server", status: 503 }
      }),
      record(2, "2026-11-08T09:05:00.000Z")
    ],
    null
  );
  const pending = outage.find((row) => row.key.endsWith("000000000002"));
  assert.equal(
    pending?.kind === "local" && pending.delivery.message,
    "pending"
  );
});

test("a queued OG shows once; its hidden nutrient basis stays off the timeline", () => {
  const measuredAt = "2026-11-08T09:00:00.000Z";
  const [og, basis] = originalGravityEntries({
    chosenOg: 1.1,
    suggestedOg: 1.1,
    suggestedOgSource: "recipe",
    estimatedFg: 1.01,
    datetime: measuredAt
  });
  const queued = [og, basis].map((payload, index) =>
    createOutboxRecord({
      account: ACCOUNT,
      input: {
        brewId: "brew-1",
        payload: { ...payload, datetime: measuredAt }
      },
      clientEntryId: `00000000-0000-4000-8000-00000000010${index}`,
      now: Date.parse("2026-11-08T12:00:00.000Z")
    })
  );
  const rows = mergeTimelineWithOutbox([], queued, "PRIMARY");
  assert.deepEqual(
    rows.map((row) => row.key),
    ["local:00000000-0000-4000-8000-000000000100"]
  );
  assert.deepEqual(rows[0].item.detail, {
    kind: "gravity",
    value: 1.1,
    role: "OG"
  });
});

test("discarding a queued OG also discards its hidden nutrient basis", () => {
  const measuredAt = "2026-11-08T09:00:00.000Z";
  const [og, basis] = originalGravityEntries({
    chosenOg: 1.1,
    suggestedOg: 1.1,
    suggestedOgSource: "recipe",
    estimatedFg: 1.01,
    datetime: measuredAt
  });
  const queue = (payload: typeof og, id: number, brewId = "brew-1") =>
    createOutboxRecord({
      account: ACCOUNT,
      input: { brewId, payload: { ...payload, datetime: measuredAt } },
      clientEntryId: `00000000-0000-4000-8000-00000000020${id}`,
      now: Date.parse("2026-11-08T12:00:00.000Z")
    });
  const ogRecord = queue(og, 0);
  const basisRecord = queue(basis, 1);
  const otherBrewBasis = queue(basis, 2, "brew-2");
  const reading = record(3, "2026-11-08T09:05:00.000Z");
  const all = [ogRecord, basisRecord, otherBrewBasis, reading];

  assert.deepEqual(
    recordsDiscardedWith(ogRecord, all).map((item) => item.clientEntryId),
    [ogRecord.clientEntryId, basisRecord.clientEntryId]
  );
  // A basis already being sent is left alone.
  const sending = withDelivery(basisRecord, { status: "sending" });
  assert.deepEqual(
    recordsDiscardedWith(ogRecord, [ogRecord, sending]).map(
      (item) => item.clientEntryId
    ),
    [ogRecord.clientEntryId]
  );
  // Discarding an entry saved at another time leaves the basis queued.
  assert.deepEqual(
    recordsDiscardedWith(reading, all).map((item) => item.clientEntryId),
    [reading.clientEntryId]
  );
});
