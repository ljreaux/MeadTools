import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo } from "react";

import { apiBaseUrl } from "@/config/api";
import { normalizeApiOrigin } from "@/outbox/entry-outbox-record";
import { useSession } from "@/providers/app-providers";

import {
  cancelBrewReminders,
  dismissRecentReminders,
  listBrewReminders,
  listRecentReminders
} from "./brew-reminders";
import type { ReminderAccount } from "./reminder-logic";

/** The signed-in account reminders belong to, or null when signed out. */
export function useReminderAccount(): ReminderAccount | null {
  const userId = useSession().session?.id ?? null;
  return useMemo(
    () => (userId === null ? null : { userId, apiOrigin: normalizeApiOrigin(apiBaseUrl) }),
    [userId]
  );
}

export const brewRemindersKey = (userId: number | undefined, brewId: string) =>
  ["brew-reminders", userId, brewId] as const;

/** The brew's upcoming reminders on this device. */
export function useBrewReminders(brewId: string) {
  const account = useReminderAccount();
  return useQuery({
    queryKey: brewRemindersKey(account?.userId, brewId),
    queryFn: () => (account ? listBrewReminders(account, brewId) : []),
    enabled: Boolean(account && brewId),
    // Local and cheap to read; fired reminders drop out on the next read.
    staleTime: 0,
    networkMode: "always"
  });
}

/** The brew's reminders that fired in the last few days and weren't dismissed, newest first. */
export function useRecentBrewReminders(brewId: string) {
  const account = useReminderAccount();
  return useQuery({
    queryKey: [...brewRemindersKey(account?.userId, brewId), "recent"],
    queryFn: () => (account ? listRecentReminders(account, brewId) : []),
    enabled: Boolean(account && brewId),
    staleTime: 0,
    networkMode: "always"
  });
}

/** Removes a fired reminder from the brew and its Recent list. */
export function useDismissRecentReminder(brewId: string) {
  const account = useReminderAccount();
  const queryClient = useQueryClient();
  return useCallback(
    (id: string) => {
      if (!account) return;
      void dismissRecentReminders([id])
        .then(() => queryClient.invalidateQueries({ queryKey: brewRemindersKey(account.userId, brewId) }))
        .catch(() => undefined);
    },
    [account, brewId, queryClient]
  );
}

/**
 * Cancels the brew's reminders on this device once `when` is true: the brew
 * is finished, or it no longer exists.
 */
export function useCancelBrewRemindersWhen(brewId: string, when: boolean) {
  const account = useReminderAccount();
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!when || !account || !brewId) return;
    void cancelBrewReminders(account, brewId)
      .then(() => queryClient.invalidateQueries({ queryKey: brewRemindersKey(account.userId, brewId) }))
      .catch(() => undefined);
  }, [account, brewId, queryClient, when]);
}
