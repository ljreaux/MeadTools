import assert from "node:assert/strict";
import test from "node:test";

import {
  emptyHistory,
  parseHistory,
  recentReminders,
  RECENT_REMINDER_DAYS,
  withReminder,
  withoutReminders
} from "@/reminders/reminder-history";
import type { BrewReminder } from "@/reminders/reminder-logic";

const DAY = 24 * 60 * 60 * 1000;
const now = new Date("2027-01-10T12:00:00Z");
const account = { userId: 2, apiOrigin: "http://localhost:3000" };
const other = { userId: 3, apiOrigin: "http://localhost:3000" };

function reminder(id: string, offsetDays: number, extra: Partial<BrewReminder> = {}): BrewReminder {
  return {
    id, account, brewId: "b1", brewName: "Brew", note: id,
    at: new Date(now.getTime() + offsetDays * DAY), ...extra
  };
}

function historyOf(...items: BrewReminder[]) {
  return items.reduce(withReminder, emptyHistory());
}

test("Recent lists fired reminders from the last 7 days, newest first", () => {
  const history = historyOf(
    reminder("old", -RECENT_REMINDER_DAYS - 1),
    reminder("week", -6),
    reminder("hour", -1 / 24),
    reminder("upcoming", 1),
    reminder("other-brew", -1, { brewId: "b2" }),
    reminder("other-account", -1, { account: other })
  );
  assert.deepEqual(recentReminders(history, account, "b1", now).map((item) => item.id), ["hour", "week"]);
});

test("removing copies also prunes ones past the Recent window but keeps upcoming ones", () => {
  const history = historyOf(reminder("old", -8), reminder("fired", -1), reminder("upcoming", 2));
  const next = withoutReminders(history, (item) => item.id === "fired", now);
  assert.deepEqual(next.reminders.map((item) => item.id), ["upcoming"]);
});

test("saving a reminder again replaces its copy and nutrient tags survive", () => {
  const tagged = reminder("n1", -1, { nutrient: { index: 1, total: 3 } });
  const history = withReminder(historyOf(reminder("n1", -2)), tagged);
  assert.equal(history.reminders.length, 1);
  assert.deepEqual(recentReminders(history, account, "b1", now)[0].nutrient, { index: 1, total: 3 });
});

test("an unreadable history file starts empty", () => {
  assert.deepEqual(parseHistory(null), emptyHistory());
  assert.deepEqual(parseHistory("{not json"), emptyHistory());
  assert.deepEqual(parseHistory(JSON.stringify({ version: 2, reminders: [] })), emptyHistory());
  const kept = parseHistory(JSON.stringify({ version: 1, reminders: [{ id: "a", data: {} }, { nope: 1 }] }));
  assert.deepEqual(kept.reminders.map((item) => item.id), ["a"]);
});
