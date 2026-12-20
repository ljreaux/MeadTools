import { useQueryClient } from "@tanstack/react-query";
import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { useEffect } from "react";
import { Platform } from "react-native";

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
 * reminder is tapped. Renders nothing; mount it once the session is known.
 */
export function ReminderNotifications() {
  const { status } = useSession();
  const account = useReminderAccount();
  const router = useRouter();
  const queryClient = useQueryClient();

  // Sign-out, an expired session, account deletion and another account
  // signing in all end here: no reminder fires for an account not signed in.
  useEffect(() => {
    if (!supported || status === "loading") return;
    void cancelRemindersOutsideAccount(account).catch(() => undefined);
  }, [account, status]);

  useEffect(() => {
    if (!supported || !account) return;
    let active = true;

    const open = (response: Notifications.NotificationResponse) => {
      if (response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
      const data = response.notification.request.content.data;
      if (!parseReminderData(data)) return;
      void Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
      const brewId = reminderTapBrewId(data, account);
      if (brewId) router.push({ pathname: "/brews/[id]", params: { id: brewId } });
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
    return () => {
      active = false;
      tapped.remove();
      received.remove();
    };
  }, [account, queryClient, router]);

  return null;
}
