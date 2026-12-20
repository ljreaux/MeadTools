import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo } from "react";
import { Alert } from "react-native";
import { useTranslation } from "react-i18next";

import type { BrewResponse } from "@meadtools/api-contract";

import { plannedAdditionRows } from "@/entries/planned-additions";
import type { BrewEntryOutboxRecord } from "@/outbox/entry-outbox-record";

import {
  deleteBrewReminders,
  listBrewReminders,
  requestNotificationAccess,
  saveNutrientReminders
} from "./brew-reminders";
import {
  hasDefaultNutrientTimes,
  nutrientDrafts,
  nutrientRows,
  staleNutrientReminderIds,
  type NutrientDraft
} from "./nutrient-schedule";
import type { BrewReminder, ReminderAccount } from "./reminder-logic";
import {
  brewRemindersKey,
  useBrewReminders,
  useRecentBrewReminders,
  useReminderAccount
} from "./use-brew-reminders";

type Translate = ReturnType<typeof useTranslation>["t"];

/** The planned nutrient additions of a brew, counting entries queued on this device. */
export function useNutrientRows(brew: BrewResponse | undefined, records: readonly BrewEntryOutboxRecord[]) {
  const { t } = useTranslation();
  return useMemo(() => {
    if (!brew) return [];
    const plan = plannedAdditionRows(brew, records, (index) => t("brews.primary.nutrientAddition", { index }));
    return nutrientRows(plan.rows).map((row) => ({
      index: row.meta?.nutrientAdditionIndex as number,
      status: row.status,
      components: row.components ?? []
    }));
  }, [brew, records, t]);
}

/** Each nutrient's amount for one addition, for example "Fermaid O 3.2 g, DAP 1 g". */
export function nutrientAmounts(components: NutrientDraft["components"], language: string) {
  const grams = new Intl.NumberFormat(language, { maximumFractionDigits: 2 });
  return components.map((component) => `${component.name} ${grams.format(component.amount)} ${component.unit}`).join(", ");
}

/** The text a nutrient reminder shows: which addition and how much of each nutrient. */
export function nutrientReminderBody(draft: Pick<NutrientDraft, "tag" | "components">, t: Translate, language: string) {
  const amounts = nutrientAmounts(draft.components, language);
  return t("mobileReminders.nutrient.body", {
    index: draft.tag.index,
    total: draft.tag.total,
    amounts
  });
}

/** Schedules the included drafts as the brew's nutrient reminders, replacing `replaces`. */
export function scheduleNutrientDrafts(args: {
  account: ReminderAccount;
  brewId: string;
  brewName: string;
  drafts: readonly NutrientDraft[];
  replaces: readonly string[];
  t: Translate;
  language: string;
}) {
  const inputs = args.drafts
    .filter((draft): draft is NutrientDraft & { at: Date } => draft.include && draft.at !== null)
    .map((draft) => ({
      account: args.account,
      brewId: args.brewId,
      brewName: args.brewName,
      note: nutrientReminderBody(draft, args.t, args.language),
      at: draft.at,
      nutrient: draft.tag
    }));
  return saveNutrientReminders(inputs, args.replaces, {
    fallbackBody: args.t("mobileReminders.fallbackBody"),
    channelName: args.t("mobileReminders.channelName")
  });
}

/**
 * Keeps the brew's nutrient reminders in step with the brew: a reminder,
 * upcoming or fired, goes once its addition is logged or the plan changes.
 * Also reports the additions whose reminder has fired but aren't logged yet.
 */
export function useNutrientReminders(brew: BrewResponse | undefined, records: readonly BrewEntryOutboxRecord[]) {
  const account = useReminderAccount();
  const queryClient = useQueryClient();
  const rows = useNutrientRows(brew, records);
  const brewId = brew?.id ?? "";
  const reminders = useBrewReminders(brewId);
  const recent = useRecentBrewReminders(brewId);
  const nutrient = useMemo(
    () => [...(reminders.data ?? []), ...(recent.data ?? [])].filter((reminder) => reminder.nutrient),
    [recent.data, reminders.data]
  );

  // Only judge against a loaded brew: no brew yet is not "no nutrient plan".
  const staleIds = useMemo(
    () => (brew ? staleNutrientReminderIds(nutrient, rows) : []),
    [brew, nutrient, rows]
  );
  const staleKey = staleIds.join(",");
  useEffect(() => {
    if (!account || !brewId || !staleKey) return;
    void deleteBrewReminders(staleKey.split(","))
      .then(() => queryClient.invalidateQueries({ queryKey: brewRemindersKey(account.userId, brewId) }))
      .catch(() => undefined);
  }, [account, brewId, queryClient, staleKey]);

  // Fired, not dismissed and the addition still not logged: oldest first.
  const due = useMemo(
    () => (recent.data ?? [])
      .filter((reminder) => reminder.nutrient && !staleIds.includes(reminder.id))
      .sort((a, b) => a.at.getTime() - b.at.getTime()),
    [recent.data, staleIds]
  );

  return { rows, reminders: nutrient, due };
}

/**
 * Offers nutrient reminders once a brew moves to Primary, when its recipe has
 * a nutrient plan with additions left and none are set yet. "Remind me"
 * schedules the default times; "Choose times" opens the form.
 */
export function useNutrientReminderOffer() {
  const { t, i18n } = useTranslation();
  const account = useReminderAccount();
  const queryClient = useQueryClient();

  return useCallback(
    async (args: {
      brew: BrewResponse;
      brewName: string;
      rows: ReturnType<typeof useNutrientRows>;
      anchor: Date;
    }) => {
      if (!account) return;
      const open = args.rows.filter((row) => row.status === "available");
      if (open.length === 0) return;
      let existing: BrewReminder[];
      try {
        existing = await listBrewReminders(account, args.brew.id);
      } catch {
        return;
      }
      if (existing.some((reminder) => reminder.nutrient)) return;

      const total = args.rows.length;
      const choose = () =>
        router.push({
          pathname: "/nutrient-reminders",
          params: { brewId: args.brew.id, name: args.brewName, anchor: args.anchor.toISOString() }
        });
      const remindMe = async () => {
        const access = await requestNotificationAccess();
        if (access !== "granted") {
          choose();
          return;
        }
        const drafts = nutrientDrafts({ rows: args.rows, anchor: args.anchor, now: new Date() });
        try {
          await scheduleNutrientDrafts({
            account,
            brewId: args.brew.id,
            brewName: args.brewName,
            drafts,
            replaces: [],
            t,
            language: i18n.language
          });
        } catch {
          choose();
          return;
        } finally {
          void queryClient.invalidateQueries({ queryKey: brewRemindersKey(account.userId, args.brew.id) });
        }
      };

      const withDefaults = hasDefaultNutrientTimes(total);
      Alert.alert(
        t("mobileReminders.nutrient.offerTitle"),
        withDefaults
          ? t(total === 4 ? "mobileReminders.nutrient.offerBodyFour" : "mobileReminders.nutrient.offerBodyThree")
          : t("mobileReminders.nutrient.offerBodyOther", { count: total }),
        [
          { text: t("mobileReminders.nutrient.notNow"), style: "cancel" },
          { text: t("mobileReminders.nutrient.chooseTimes"), onPress: choose },
          ...(withDefaults
            ? [{ text: t("mobileReminders.nutrient.remindMe"), onPress: () => void remindMe() }]
            : [])
        ]
      );
    },
    [account, i18n.language, queryClient, t]
  );
}
