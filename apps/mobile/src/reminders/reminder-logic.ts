import { sameAccount, type OutboxAccount } from "@/outbox/entry-outbox-record";

/** Marks notifications this app scheduled as brew reminders. */
export const BREW_REMINDER_KIND = "meadtools.brewReminder";
/** The Android channel brew reminders are posted to. */
export const BREW_REMINDER_CHANNEL = "brew-reminders";
/** Longest note a reminder keeps; a notification shows only a few lines. */
export const REMINDER_NOTE_MAX = 200;

export type ReminderAccount = OutboxAccount;

/** Which of the recipe's nutrient additions a reminder is for. */
export type NutrientReminderTag = {
  /** The addition's number, from 1. */
  index: number;
  /** How many additions the recipe plans. */
  total: number;
};

/** A reminder the brewer set on a brew. It lives only on this device. */
export type BrewReminder = {
  /** The scheduled notification's identifier. */
  id: string;
  account: ReminderAccount;
  brewId: string;
  /** The brew's name when the reminder was saved; the notification's title. */
  brewName: string;
  note: string;
  at: Date;
  /** Set for a nutrient addition reminder. */
  nutrient?: NutrientReminderTag;
};

/** What a reminder carries in its notification's `data`. */
export type BrewReminderData = {
  kind: typeof BREW_REMINDER_KIND;
  version: 1;
  userId: number;
  apiOrigin: string;
  brewId: string;
  brewName: string;
  note: string;
  at: string;
  /** The app route a tap opens. */
  url: string;
  nutrient?: NutrientReminderTag;
};

/** The scheduled-notification fields this module reads. */
export type ScheduledRequest = {
  identifier: string;
  content: { data?: unknown };
};

export type ReminderProblem = "invalidDate" | "past" | "noteTooLong";

export function brewReminderUrl(brewId: string) {
  return `/brews/${encodeURIComponent(brewId)}`;
}

export function reminderData(reminder: BrewReminder): BrewReminderData {
  return {
    kind: BREW_REMINDER_KIND,
    version: 1,
    userId: reminder.account.userId,
    apiOrigin: reminder.account.apiOrigin,
    brewId: reminder.brewId,
    brewName: reminder.brewName,
    note: reminder.note,
    at: reminder.at.toISOString(),
    url: brewReminderUrl(reminder.brewId),
    ...(reminder.nutrient ? { nutrient: reminder.nutrient } : {})
  };
}

/** Reads a brew reminder's data, or null for any other notification. */
export function parseReminderData(data: unknown): BrewReminderData | null {
  if (!data || typeof data !== "object") return null;
  const value = data as Record<string, unknown>;
  if (value.kind !== BREW_REMINDER_KIND || value.version !== 1) return null;
  if (
    typeof value.userId !== "number" ||
    typeof value.apiOrigin !== "string" ||
    typeof value.brewId !== "string" ||
    typeof value.brewName !== "string" ||
    typeof value.note !== "string" ||
    typeof value.at !== "string" ||
    typeof value.url !== "string"
  ) {
    return null;
  }
  if (value.nutrient !== undefined && !isNutrientTag(value.nutrient)) return null;
  return value as BrewReminderData;
}

function isNutrientTag(value: unknown): value is NutrientReminderTag {
  if (!value || typeof value !== "object") return false;
  const tag = value as Record<string, unknown>;
  return (
    Number.isInteger(tag.index) && (tag.index as number) >= 1 &&
    Number.isInteger(tag.total) && (tag.total as number) >= 1
  );
}

/** A scheduled notification as a brew reminder, or null for anything else. */
export function parseReminder(request: ScheduledRequest): BrewReminder | null {
  const data = parseReminderData(request.content.data);
  if (!data) return null;
  const at = new Date(data.at);
  if (Number.isNaN(at.getTime())) return null;
  return {
    id: request.identifier,
    account: { userId: data.userId, apiOrigin: data.apiOrigin },
    brewId: data.brewId,
    brewName: data.brewName,
    note: data.note,
    at,
    ...(data.nutrient ? { nutrient: data.nutrient } : {})
  };
}

/** The account's reminders for one brew, soonest first; with `after`, only later ones. */
export function remindersForBrew(
  requests: readonly ScheduledRequest[],
  account: ReminderAccount,
  brewId: string,
  after?: Date
): BrewReminder[] {
  return requests
    .map(parseReminder)
    .filter((reminder): reminder is BrewReminder =>
      reminder !== null &&
      reminder.brewId === brewId &&
      sameAccount(reminder.account, account) &&
      (after === undefined || reminder.at.getTime() > after.getTime())
    )
    .sort((a, b) => a.at.getTime() - b.at.getTime());
}

/**
 * Identifiers of brew reminders that don't belong to `account`: all of them
 * when nobody is signed in. Other notifications are left alone.
 */
export function reminderIdsOutsideAccount(
  requests: readonly ScheduledRequest[],
  account: ReminderAccount | null
): string[] {
  return requests
    .map((request) => ({ id: request.identifier, data: parseReminderData(request.content.data) }))
    .filter(({ data }) =>
      data !== null &&
      (account === null || !sameAccount({ userId: data.userId, apiOrigin: data.apiOrigin }, account))
    )
    .map(({ id }) => id);
}

/** Identifiers of the account's reminders for one brew. */
export function reminderIdsForBrew(
  requests: readonly ScheduledRequest[],
  account: ReminderAccount,
  brewId: string
): string[] {
  return remindersForBrew(requests, account, brewId).map((reminder) => reminder.id);
}

/**
 * The brew a tapped notification should open: only for a brew reminder of the
 * signed-in account, so another account's brew is never opened.
 */
export function reminderTapBrewId(data: unknown, account: ReminderAccount | null): string | null {
  const reminder = parseReminderData(data);
  if (!reminder || !account) return null;
  if (!sameAccount({ userId: reminder.userId, apiOrigin: reminder.apiOrigin }, account)) return null;
  return reminder.brewId;
}

export function reminderProblem(input: { at: Date; note: string }, now: Date): ReminderProblem | null {
  if (Number.isNaN(input.at.getTime())) return "invalidDate";
  // Any later moment works, even the next minute a few seconds away.
  if (input.at.getTime() <= now.getTime()) return "past";
  if (input.note.trim().length > REMINDER_NOTE_MAX) return "noteTooLong";
  return null;
}

/** A new reminder's starting time: 9:00 tomorrow, local time. */
export function defaultReminderTime(now: Date): Date {
  const next = new Date(now);
  next.setDate(next.getDate() + 1);
  next.setHours(9, 0, 0, 0);
  return next;
}
