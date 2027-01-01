import assert from "node:assert/strict";
import test from "node:test";

import {
  daysFromNow,
  hasDefaultNutrientTimes,
  nutrientDrafts,
  primaryStartedAt,
  staleNutrientReminderIds,
  type NutrientRowLike
} from "@/reminders/nutrient-schedule";
import { parseReminder, reminderData, type BrewReminder } from "@/reminders/reminder-logic";

const HOUR = 60 * 60 * 1000;
const anchor = new Date("2027-01-01T18:00:00Z");
const now = new Date("2027-01-01T18:01:00Z");
const account = { userId: 2, apiOrigin: "http://localhost:3000" };
const component = { name: "Fermaid O", amount: 2.5, unit: "g" };

function rows(total: number, logged: number[] = []): NutrientRowLike[] {
  return Array.from({ length: total }, (_, i) => ({
    index: i + 1,
    status: logged.includes(i + 1) ? "logged" : "available",
    components: [component]
  }));
}

function reminder(index: number, total: number, extra: Partial<BrewReminder> = {}): BrewReminder {
  return {
    id: `r${index}`,
    account,
    brewId: "b1",
    brewName: "Brew",
    note: "",
    at: new Date(anchor.getTime() + index * 24 * HOUR),
    nutrient: { index, total },
    ...extra
  };
}

test("four additions default to 24, 48 and 72 hours, then day 7", () => {
  const drafts = nutrientDrafts({ rows: rows(4), anchor, now });
  assert.deepEqual(drafts.map((draft) => (draft.at!.getTime() - anchor.getTime()) / HOUR), [24, 48, 72, 168]);
  assert.ok(drafts.every((draft) => draft.include && draft.tag.total === 4));
});

test("three additions default to 24, 48 and 72 hours with no sugar break", () => {
  const drafts = nutrientDrafts({ rows: rows(3), anchor, now });
  assert.deepEqual(drafts.map((draft) => (draft.at!.getTime() - anchor.getTime()) / HOUR), [24, 48, 72]);
});

test("other counts have no default times", () => {
  for (const total of [1, 2, 5]) {
    assert.equal(hasDefaultNutrientTimes(total), false);
    assert.ok(nutrientDrafts({ rows: rows(total), anchor, now }).every((draft) => draft.at === null));
  }
  assert.equal(hasDefaultNutrientTimes(3), true);
  assert.equal(hasDefaultNutrientTimes(4), true);
});

test("logged additions are left out and passed defaults wait for a pick", () => {
  const later = new Date(anchor.getTime() + 30 * HOUR);
  const drafts = nutrientDrafts({ rows: rows(4, [1]), anchor, now: later });
  assert.deepEqual(drafts.map((draft) => draft.tag.index), [2, 3, 4]);
  assert.equal(drafts[0].at!.getTime(), anchor.getTime() + 48 * HOUR);
  const late = nutrientDrafts({ rows: rows(4), anchor, now: later });
  assert.equal(late[0].at, null);
});

test("existing reminders keep their times; additions without one start off", () => {
  const moved = new Date(anchor.getTime() + 36 * HOUR);
  const drafts = nutrientDrafts({ rows: rows(3), anchor, now, existing: [reminder(1, 3, { at: moved })] });
  assert.equal(drafts[0].at!.getTime(), moved.getTime());
  assert.deepEqual(drafts.map((draft) => draft.include), [true, false, false]);
});

test("a reminder goes once its addition is logged or the plan changes", () => {
  const set = [reminder(1, 4), reminder(2, 4), reminder(3, 3), { ...reminder(5, 4), nutrient: undefined }];
  assert.deepEqual(staleNutrientReminderIds(set, rows(4, [1])), ["r1", "r3"]);
  assert.deepEqual(staleNutrientReminderIds(set, []), ["r1", "r2", "r3"]);
  assert.deepEqual(
    staleNutrientReminderIds(set, rows(4).map((row) => (row.index === 2 ? { ...row, status: "queued" } : row))),
    ["r2", "r3"]
  );
});

test("quick choices count whole days from now", () => {
  assert.equal(daysFromNow(now, 2).getTime() - now.getTime(), 48 * HOUR);
});

test("nutrient tags survive the notification round trip", () => {
  const saved = reminder(4, 4);
  const parsed = parseReminder({ identifier: saved.id, content: { data: reminderData(saved) } });
  assert.deepEqual(parsed?.nutrient, saved.nutrient);
  const broken = { ...reminderData(saved), nutrient: { index: 0, total: 4 } };
  assert.equal(parseReminder({ identifier: "x", content: { data: broken } }), null);
});

test("Primary starts at the latest move to Primary, saved or queued", () => {
  const entries = [
    { type: "STAGE_CHANGE", datetime: "2027-01-01T10:00:00Z", data: { to: "PRIMARY" } },
    { type: "STAGE_CHANGE", datetime: "2027-01-05T10:00:00Z", data: { to: "SECONDARY" } },
    { type: "GRAVITY", datetime: "2027-01-06T10:00:00Z", data: {} }
  ];
  assert.equal(primaryStartedAt(entries, [])?.toISOString(), "2027-01-01T10:00:00.000Z");
  const queued = [{ measuredAt: "2027-01-07T08:00:00Z", request: { type: "STAGE_CHANGE", stage_to: "PRIMARY" }, delivery: { status: "pending" } }];
  assert.equal(primaryStartedAt(entries, queued)?.toISOString(), "2027-01-07T08:00:00.000Z");
  const rejected = [{ ...queued[0], delivery: { status: "terminal_failure" } }];
  assert.equal(primaryStartedAt(entries, rejected)?.toISOString(), "2027-01-01T10:00:00.000Z");
  assert.equal(primaryStartedAt([], []), null);
});
