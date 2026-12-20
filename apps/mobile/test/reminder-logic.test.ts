import assert from "node:assert/strict";
import test from "node:test";

import {
  BREW_REMINDER_KIND,
  brewReminderUrl,
  defaultReminderTime,
  parseReminder,
  reminderData,
  reminderIdsForBrew,
  reminderIdsOutsideAccount,
  reminderProblem,
  remindersForBrew,
  reminderTapBrewId,
  REMINDER_NOTE_MAX,
  type BrewReminder,
  type ScheduledRequest
} from "../src/reminders/reminder-logic";

const local = { userId: 2, apiOrigin: "http://localhost:3000" };
const other = { userId: 5, apiOrigin: "http://localhost:3000" };
const preview = { userId: 2, apiOrigin: "https://preview.meadtools.com" };

function reminder(overrides: Partial<BrewReminder> = {}): BrewReminder {
  return {
    id: "r1",
    account: local,
    brewId: "brew-a",
    brewName: "Traditional",
    note: "Rack to secondary",
    at: new Date("2027-01-20T15:00:00.000Z"),
    ...overrides
  };
}

function scheduled(value: BrewReminder): ScheduledRequest {
  return { identifier: value.id, content: { data: reminderData(value) } };
}

test("a reminder round-trips through its notification data", () => {
  const value = reminder();
  assert.deepEqual(parseReminder(scheduled(value)), value);
  assert.equal(reminderData(value).url, "/brews/brew-a");
});

test("other notifications and damaged data are not reminders", () => {
  assert.equal(parseReminder({ identifier: "x", content: { data: { url: "/brews/a" } } }), null);
  assert.equal(parseReminder({ identifier: "x", content: {} }), null);
  const data = { ...reminderData(reminder()), at: "not a date" };
  assert.equal(parseReminder({ identifier: "x", content: { data } }), null);
  const future = { ...reminderData(reminder()), version: 2 };
  assert.equal(parseReminder({ identifier: "x", content: { data: future } }), null);
  assert.equal(parseReminder({ identifier: "x", content: { data: { kind: BREW_REMINDER_KIND } } }), null);
});

test("a brew lists only its own account's reminders, soonest first", () => {
  const requests = [
    scheduled(reminder({ id: "late", at: new Date("2027-02-01T00:00:00Z") })),
    scheduled(reminder({ id: "soon", at: new Date("2027-01-02T00:00:00Z") })),
    scheduled(reminder({ id: "other-brew", brewId: "brew-b" })),
    scheduled(reminder({ id: "other-user", account: other })),
    scheduled(reminder({ id: "other-server", account: preview })),
    { identifier: "unrelated", content: { data: { kind: "something-else" } } }
  ];
  assert.deepEqual(remindersForBrew(requests, local, "brew-a").map((r) => r.id), ["soon", "late"]);
  assert.deepEqual(reminderIdsForBrew(requests, local, "brew-a"), ["soon", "late"]);
});

test("reminders of other accounts are cancelled, and all of them when signed out", () => {
  const requests = [
    scheduled(reminder({ id: "mine" })),
    scheduled(reminder({ id: "other-user", account: other })),
    scheduled(reminder({ id: "other-server", account: preview })),
    { identifier: "unrelated", content: { data: { kind: "something-else" } } }
  ];
  assert.deepEqual(reminderIdsOutsideAccount(requests, local), ["other-user", "other-server"]);
  assert.deepEqual(reminderIdsOutsideAccount(requests, null), ["mine", "other-user", "other-server"]);
});

test("a tap opens the brew only for the signed-in account", () => {
  const data = reminderData(reminder());
  assert.equal(reminderTapBrewId(data, local), "brew-a");
  assert.equal(reminderTapBrewId(data, other), null);
  assert.equal(reminderTapBrewId(data, preview), null);
  assert.equal(reminderTapBrewId(data, null), null);
  assert.equal(reminderTapBrewId({ url: "/account" }, local), null);
});

test("only reminders still to come are listed when asked", () => {
  const requests = [
    scheduled(reminder({ id: "fired", at: new Date("2027-01-01T08:00:00Z") })),
    scheduled(reminder({ id: "next", at: new Date("2027-01-01T10:00:00Z") }))
  ];
  const now = new Date("2027-01-01T09:00:00Z");
  assert.deepEqual(remindersForBrew(requests, local, "brew-a", now).map((r) => r.id), ["next"]);
});

test("brew ids are escaped in the route", () => {
  assert.equal(brewReminderUrl("a/b?c"), "/brews/a%2Fb%3Fc");
});

test("reminders must be in the future, with a short note", () => {
  const now = new Date("2027-01-01T12:00:00Z");
  assert.equal(reminderProblem({ at: new Date("2027-01-02T12:00:00Z"), note: "" }, now), null);
  // The next minute counts even when it is only seconds away.
  assert.equal(reminderProblem({ at: new Date("2027-01-01T12:00:05Z"), note: "" }, now), null);
  assert.equal(reminderProblem({ at: now, note: "" }, now), "past");
  assert.equal(reminderProblem({ at: new Date("2026-12-31T12:00:00Z"), note: "" }, now), "past");
  assert.equal(reminderProblem({ at: new Date(Number.NaN), note: "" }, now), "invalidDate");
  const long = "x".repeat(REMINDER_NOTE_MAX + 1);
  assert.equal(reminderProblem({ at: new Date("2027-01-02T12:00:00Z"), note: long }, now), "noteTooLong");
  assert.equal(
    reminderProblem({ at: new Date("2027-01-02T12:00:00Z"), note: `  ${"x".repeat(REMINDER_NOTE_MAX)}  ` }, now),
    null
  );
});

test("a new reminder starts at 9:00 tomorrow, local time", () => {
  const next = defaultReminderTime(new Date(2027, 0, 31, 22, 45));
  assert.deepEqual(
    [next.getFullYear(), next.getMonth(), next.getDate(), next.getHours(), next.getMinutes()],
    [2027, 1, 1, 9, 0]
  );
});
