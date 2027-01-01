import { useQueryClient } from "@tanstack/react-query";
import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { useEffect } from "react";
import { AppState, Platform } from "react-native";

import { useSession } from "@/providers/app-providers";

import { cancelRemindersOutsideAccount } from "./brew-reminders";
import { parseReminderData, reminderTapBrewId } from "./reminder-logic";
import { useReminderAccount } from "./use-brew-reminders";

const supported = Platform.OS === "ios" || Platform.OS === "android";

if (supported) {
  // Without a handler, a reminder due while the app is open isn't shown.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false
    })
  });
}

/**
 * Keeps brew reminders with the signed-in account and opens the brew when a
 * reminder is tapped (and a nutrient reminder's addition). Renders nothing; mount it once the session is known.
 */
export function ReminderNotifications() {
  const { leftAccount } = useSession();
  const account = useReminderAccount();
  const router = useRouter();
  const queryClient = useQueryClient();

  // Signing out, deleting the account and another account signing in all end
  // here. An expired session keeps its reminders: the same person is asked to
  // sign in again, and cancelled reminders would not come back.
  useEffect(() => {
    if (!supported || (!account && !leftAccount)) return;
    void cancelRemindersOutsideAccount(account).catch(() => undefined);
  }, [account, leftAccount]);

  useEffect(() => {
    if (!supported || !account) return;
    let active = true;

    const open = (response: Notifications.NotificationResponse) => {
      if (response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
      const data = response.notification.request.content.data;
      if (!parseReminderData(data)) return;
      void Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
      const brewId = reminderTapBrewId(data, account);
      if (!brewId) return;
      // A nutrient reminder goes on to that addition's form once the brew loads.
      const index = parseReminderData(data)?.nutrient?.index;
      router.push({
        pathname: "/brews/[id]",
        params: index ? { id: brewId, nutrient: String(index) } : { id: brewId }
      });
    };

    // A tap that launched the app arrives before this listener exists.
    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (active && response) open(response);
    });
    const tapped = Notifications.addNotificationResponseReceivedListener(open);
    // A reminder that fires while the app is open leaves the brew's list.
    const received = Notifications.addNotificationReceivedListener((notification) => {
      if (parseReminderData(notification.request.content.data)) {
        void queryClient.invalidateQueries({ queryKey: ["brew-reminders"] });
      }
    });
    // Reminders that fired while the app was away move to Recent.
    const resumed = AppState.addEventListener("change", (state) => {
      if (state === "active") void queryClient.invalidateQueries({ queryKey: ["brew-reminders"] });
    });
    return () => {
      active = false;
      tapped.remove();
      received.remove();
      resumed.remove();
    };
  }, [account, queryClient, router]);

  return null;
}
