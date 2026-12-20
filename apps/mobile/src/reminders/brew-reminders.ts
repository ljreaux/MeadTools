import { randomUUID } from "expo-crypto";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import {
  BREW_REMINDER_CHANNEL,
  reminderData,
  reminderIdsForBrew,
  reminderIdsOutsideAccount,
  remindersForBrew,
  type BrewReminder,
  type ReminderAccount
} from "./reminder-logic";

/**
 * Brew reminders are the device's own scheduled notifications: the system
 * keeps them (Android reschedules them after a restart), so there is no
 * second store to keep in step. A reminder that has fired is gone.
 */
const supported = Platform.OS === "ios" || Platform.OS === "android";

export type NotificationAccess = "granted" | "undetermined" | "denied";

function accessFrom(status: Notifications.NotificationPermissionsStatus): NotificationAccess {
  // iOS's own status is the reliable one; provisional delivery still notifies.
  const ios = status.ios?.status;
  if (ios !== undefined) {
    if (
      ios === Notifications.IosAuthorizationStatus.AUTHORIZED ||
      ios === Notifications.IosAuthorizationStatus.PROVISIONAL ||
      ios === Notifications.IosAuthorizationStatus.EPHEMERAL
    ) {
      return "granted";
    }
    return ios === Notifications.IosAuthorizationStatus.NOT_DETERMINED ? "undetermined" : "denied";
  }
  if (status.granted) return "granted";
  return status.canAskAgain ? "undetermined" : "denied";
}

export async function notificationAccess(): Promise<NotificationAccess> {
  if (!supported) return "denied";
  return accessFrom(await Notifications.getPermissionsAsync());
}

/** Asks for permission when the system still allows asking. */
export async function requestNotificationAccess(): Promise<NotificationAccess> {
  if (!supported) return "denied";
  const current = await notificationAccess();
  if (current !== "undetermined") return current;
  return accessFrom(await Notifications.requestPermissionsAsync());
}

/** Android 8+ needs a channel; its name shows in the system settings. */
async function ensureChannel(channelName: string) {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(BREW_REMINDER_CHANNEL, {
    name: channelName,
    importance: Notifications.AndroidImportance.HIGH
  });
}

async function scheduledRequests() {
  return supported ? Notifications.getAllScheduledNotificationsAsync() : [];
}

async function cancel(ids: readonly string[]) {
  await Promise.all(ids.map((id) => Notifications.cancelScheduledNotificationAsync(id)));
}

/** The brew's reminders still to come; fired ones can linger in the list briefly. */
export async function listBrewReminders(account: ReminderAccount, brewId: string) {
  return remindersForBrew(await scheduledRequests(), account, brewId, new Date());
}

export type ReminderInput = Omit<BrewReminder, "id"> & {
  /** Replaces this reminder, when editing. */
  replaces?: string;
};

export type ReminderText = {
  /** Shown when the reminder has no note. */
  fallbackBody: string;
  channelName: string;
};

export async function saveBrewReminder(input: ReminderInput, text: ReminderText) {
  if (!supported) throw new Error("Reminders need iOS or Android");
  await ensureChannel(text.channelName);
  const { replaces, ...fields } = input;
  const reminder: BrewReminder = { ...fields, note: fields.note.trim(), id: `brew-reminder-${randomUUID()}` };
  await Notifications.scheduleNotificationAsync({
    identifier: reminder.id,
    content: {
      title: reminder.brewName,
      body: reminder.note || text.fallbackBody,
      data: reminderData(reminder)
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: reminder.at,
      channelId: BREW_REMINDER_CHANNEL
    }
  });
  // Schedule the new one first, so a failure never loses the old reminder.
  if (replaces) await cancel([replaces]);
  return reminder;
}

export async function deleteBrewReminder(id: string) {
  if (supported) await cancel([id]);
}

/** Cancels the account's reminders for a brew that is finished or deleted. */
export async function cancelBrewReminders(account: ReminderAccount, brewId: string) {
  if (!supported) return;
  await cancel(reminderIdsForBrew(await scheduledRequests(), account, brewId));
}

/** Cancels reminders of any account but `account`; all of them when signed out. */
export async function cancelRemindersOutsideAccount(account: ReminderAccount | null) {
  if (!supported) return;
  await cancel(reminderIdsOutsideAccount(await scheduledRequests(), account));
}
