import { sameAccount } from "@/outbox/entry-outbox-record";

import { parseReminder, reminderData, type BrewReminder, type ReminderAccount } from "./reminder-logic";

/** How long a fired reminder stays listed under Recent. */
export const RECENT_REMINDER_DAYS = 7;
const RECENT_MS = RECENT_REMINDER_DAYS * 24 * 60 * 60 * 1000;

/**
 * A copy of every saved reminder, kept because the system drops a reminder
 * from its schedule once it fires. Cancelling, deleting or dismissing a
 * reminder removes its copy; copies older than the Recent window are pruned.
 */
export type ReminderHistory = {
  version: 1;
  reminders: { id: string; data: unknown }[];
};

export function emptyHistory(): ReminderHistory {
  return { version: 1, reminders: [] };
}

export function parseHistory(text: string | null): ReminderHistory {
  if (!text) return emptyHistory();
  try {
    const value = JSON.parse(text) as Partial<ReminderHistory>;
    if (value?.version !== 1 || !Array.isArray(value.reminders)) return emptyHistory();
    return {
      version: 1,
      reminders: value.reminders.filter(
        (item): item is { id: string; data: unknown } => typeof item?.id === "string"
      )
    };
  } catch {
    return emptyHistory();
  }
}

function reminders(history: ReminderHistory): BrewReminder[] {
  return history.reminders
    .map((item) => parseReminder({ identifier: item.id, content: { data: item.data } }))
    .filter((reminder): reminder is BrewReminder => reminder !== null);
}

export function withReminder(history: ReminderHistory, reminder: BrewReminder): ReminderHistory {
  return {
    version: 1,
    reminders: [
      ...history.reminders.filter((item) => item.id !== reminder.id),
      { id: reminder.id, data: reminderData(reminder) }
    ]
  };
}

/** Drops unreadable copies, the ones `remove` matches and those past the Recent window. */
export function withoutReminders(
  history: ReminderHistory,
  remove: (reminder: BrewReminder) => boolean,
  now: Date
): ReminderHistory {
  return {
    version: 1,
    reminders: reminders(history)
      .filter((reminder) => !remove(reminder) && reminder.at.getTime() > now.getTime() - RECENT_MS)
      .map((reminder) => ({ id: reminder.id, data: reminderData(reminder) }))
  };
}

/** The account's reminders for a brew that fired within the Recent window, newest first. */
export function recentReminders(
  history: ReminderHistory,
  account: ReminderAccount,
  brewId: string,
  now: Date
): BrewReminder[] {
  return reminders(history)
    .filter((reminder) =>
      reminder.brewId === brewId &&
      sameAccount(reminder.account, account) &&
      reminder.at.getTime() <= now.getTime() &&
      reminder.at.getTime() > now.getTime() - RECENT_MS
    )
    .sort((a, b) => b.at.getTime() - a.at.getTime());
}
