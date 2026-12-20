import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Linking, ScrollView, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";

import type { BrewResponse } from "@meadtools/api-contract";
import { colorThemes, radii, spacing, typography } from "@meadtools/design-tokens";

import { DateTimeField } from "@/components/date-time-field";
import { Pressable } from "@/components/pressable";
import { useThemeColors } from "@/hooks/useThemeColors";
import { useScrollContentWidth } from "@/layout/use-content-width";
import { useBrewEntryOutboxRecords } from "@/outbox/entry-outbox-provider";
import { useApiClient, useSession } from "@/providers/app-providers";
import { deleteBrewReminders, requestNotificationAccess } from "@/reminders/brew-reminders";
import {
  daysFromNow,
  hasDefaultNutrientTimes,
  nutrientDrafts,
  primaryStartedAt,
  QUICK_DAYS,
  type NutrientDraft
} from "@/reminders/nutrient-schedule";
import type { BrewReminder } from "@/reminders/reminder-logic";
import { brewRemindersKey, useBrewReminders, useReminderAccount } from "@/reminders/use-brew-reminders";
import { nutrientAmounts, scheduleNutrientDrafts, useNutrientRows } from "@/reminders/use-nutrient-reminders";

type Problem = "missingTime" | "past" | "nothing" | "denied" | "failed";

export default function NutrientRemindersScreen() {
  const params = useLocalSearchParams<{ brewId: string; name?: string; anchor?: string }>();
  const brewId = params.brewId ?? "";
  const { t } = useTranslation();
  const apiClient = useApiClient();
  const { session } = useSession();
  const { colors } = useThemeColors();
  const records = useBrewEntryOutboxRecords(brewId);
  const brewQuery = useQuery({
    queryKey: ["brew", session?.id, brewId],
    queryFn: () => apiClient.getBrew(brewId),
    enabled: Boolean(session && brewId)
  });
  const reminders = useBrewReminders(brewId);
  const rows = useNutrientRows(brewQuery.data, records);

  if (!brewQuery.data || reminders.isPending) {
    return (
      <View style={{ alignItems: "center", flex: 1, justifyContent: "center" }}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }
  const brew = brewQuery.data;
  const anchorParam = params.anchor ? new Date(params.anchor) : null;
  const anchor = anchorParam && !Number.isNaN(anchorParam.getTime())
    ? anchorParam
    : primaryStartedAt(brew.entries, records) ?? new Date();
  const existing = (reminders.data ?? []).filter((reminder) => reminder.nutrient);
  return (
    <NutrientForm
      anchor={anchor}
      brew={brew}
      brewName={brew.name?.trim() || brew.recipe_name || params.name || t("mobileBrews.untitled")}
      existing={existing}
      // Built once from what's loaded; a changed plan starts the form over.
      key={`${brewId}:${rows.map((row) => `${row.index}${row.status}`).join(",")}`}
      rows={rows}
    />
  );
}

function NutrientForm({
  anchor,
  brew,
  brewName,
  existing,
  rows
}: {
  anchor: Date;
  brew: BrewResponse;
  brewName: string;
  existing: BrewReminder[];
  rows: ReturnType<typeof useNutrientRows>;
}) {
  const contentWidth = useScrollContentWidth("readable", spacing.xl);
  const { colors } = useThemeColors();
  const styles = createStyles(colors);
  const { t, i18n } = useTranslation();
  const account = useReminderAccount();
  const queryClient = useQueryClient();
  const [drafts, setDrafts] = useState<NutrientDraft[]>(() =>
    nutrientDrafts({ rows, anchor, now: new Date(), existing })
  );
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);
  const total = rows.length;
  const finished = brew.stage === "COMPLETE" || Boolean(brew.end_date);

  const formatWhen = (at: Date) =>
    new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium", timeStyle: "short" }).format(at);

  function update(index: number, change: Partial<NutrientDraft>) {
    setDrafts((current) => current.map((draft) => (draft.tag.index === index ? { ...draft, ...change } : draft)));
    setProblem(null);
  }

  function check(now: Date): Problem | null {
    const included = drafts.filter((draft) => draft.include);
    if (included.length === 0) return existing.length ? null : "nothing";
    if (included.some((draft) => draft.at === null)) return "missingTime";
    if (included.some((draft) => draft.at!.getTime() <= now.getTime())) return "past";
    return null;
  }

  async function save() {
    if (busy || !account) return;
    const found = check(new Date());
    setProblem(found);
    if (found) return;
    setBusy(true);
    try {
      if (drafts.some((draft) => draft.include)) {
        const access = await requestNotificationAccess();
        if (access !== "granted") {
          setProblem("denied");
          return;
        }
        // The permission prompt can stay open past a chosen time.
        const late = check(new Date());
        if (late) {
          setProblem(late);
          return;
        }
      }
      await scheduleNutrientDrafts({
        account,
        brewId: brew.id,
        brewName,
        drafts,
        replaces: existing.map((reminder) => reminder.id),
        t,
        language: i18n.language
      });
      router.back();
    } catch {
      setProblem("failed");
    } finally {
      setBusy(false);
      void queryClient.invalidateQueries({ queryKey: brewRemindersKey(account.userId, brew.id) });
    }
  }

  async function removeAll() {
    if (busy || !account) return;
    setBusy(true);
    try {
      await deleteBrewReminders(existing.map((reminder) => reminder.id));
      router.back();
    } catch {
      setProblem("failed");
    } finally {
      setBusy(false);
      void queryClient.invalidateQueries({ queryKey: brewRemindersKey(account.userId, brew.id) });
    }
  }

  if (finished || drafts.length === 0) {
    return (
      <ScrollView contentContainerStyle={[styles.content, contentWidth.style]} onLayout={contentWidth.onLayout}>
        <Text accessibilityRole="header" style={styles.title}>{brewName}</Text>
        <Text style={styles.body}>
          {t(finished ? "mobileReminders.finished" : total ? "mobileReminders.nutrient.allLogged" : "mobileReminders.nutrient.noPlan")}
        </Text>
      </ScrollView>
    );
  }

  return (
    <ScrollView
      onLayout={contentWidth.onLayout}
      contentContainerStyle={[styles.content, contentWidth.style]}
      contentInsetAdjustmentBehavior="automatic"
    >
      <Text accessibilityRole="header" style={styles.title}>{brewName}</Text>
      <Text style={styles.hint}>
        {hasDefaultNutrientTimes(total)
          ? t("mobileReminders.nutrient.introDefaults", { when: formatWhen(anchor) })
          : t("mobileReminders.nutrient.introPick", { count: total })}
      </Text>

      {drafts.map((draft) => {
        const heading = t("mobileReminders.nutrient.additionHeading", { index: draft.tag.index, total });
        return (
          <View key={draft.tag.index} style={[styles.card, !draft.include && styles.cardOff]}>
            <Pressable
              accessibilityLabel={t("mobileReminders.nutrient.includeA11y", { addition: heading })}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: draft.include, disabled: busy }}
              disabled={busy}
              onPress={() => update(draft.tag.index, { include: !draft.include })}
              style={({ pressed }) => [styles.checkRow, pressed && styles.pressed]}
            >
              <Text style={styles.check}>{draft.include ? "☑" : "☐"}</Text>
              <Text style={styles.label}>{heading}</Text>
            </Pressable>
            <Text style={styles.body}>{nutrientAmounts(draft.components, i18n.language)}</Text>
            {draft.include ? (
              <>
                {draft.at ? (
                  <DateTimeField
                    disabled={busy}
                    label={heading}
                    onChange={(at) => update(draft.tag.index, { at })}
                    value={draft.at}
                  />
                ) : null}
                <Text style={styles.hint}>
                  {t(draft.at ? "mobileReminders.nutrient.fromNow" : "mobileReminders.nutrient.pickDay")}
                </Text>
                <View style={styles.chips}>
                  {QUICK_DAYS.map((days) => (
                    <Pressable
                      accessibilityLabel={`${heading}: ${t("mobileReminders.nutrient.inDays", { count: days })}`}
                      accessibilityRole="button"
                      disabled={busy}
                      key={days}
                      onPress={() => update(draft.tag.index, { at: daysFromNow(new Date(), days) })}
                      style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
                    >
                      <Text style={styles.chipText}>{t("mobileReminders.nutrient.days", { count: days })}</Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}
          </View>
        );
      })}

      {problem ? (
        <View accessibilityRole="alert" style={styles.problem}>
          <Text style={styles.error}>{t(`mobileReminders.nutrient.errors.${problem}`)}</Text>
          {problem === "denied" ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => void Linking.openSettings()}
              style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
            >
              <Text style={styles.secondaryButtonText}>{t("mobileReminders.openSettings")}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: busy, busy }}
        disabled={busy}
        onPress={() => void save()}
        style={({ pressed }) => [styles.primaryButton, busy && styles.buttonDisabled, pressed && styles.pressed]}
      >
        {busy ? <ActivityIndicator color={colors.onAccent} /> : null}
        <Text style={styles.primaryButtonText}>{t("mobileReminders.nutrient.save")}</Text>
      </Pressable>
      {existing.length ? (
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => void removeAll()}
          style={({ pressed }) => [styles.deleteButton, pressed && styles.pressed]}
        >
          <Text style={styles.deleteButtonText}>{t("mobileReminders.nutrient.removeAll")}</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

function createStyles(colors: typeof colorThemes.light) {
  const button = {
    alignItems: "center" as const,
    borderRadius: radii.md,
    flexDirection: "row" as const,
    gap: spacing.sm,
    justifyContent: "center" as const,
    minHeight: 48,
    paddingHorizontal: spacing.xl
  };
  return StyleSheet.create({
    content: { gap: spacing.lg, padding: spacing.xl },
    title: { color: colors.text, fontSize: typography.size.action, fontWeight: typography.weight.bold },
    label: { color: colors.text, flexShrink: 1, fontSize: typography.size.body, fontWeight: typography.weight.bold },
    body: { color: colors.text, fontSize: typography.size.body },
    hint: { color: colors.textMuted, fontSize: typography.size.caption },
    card: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.lg,
      borderWidth: 1,
      gap: spacing.md,
      padding: spacing.lg
    },
    cardOff: { opacity: 0.7 },
    checkRow: { alignItems: "center", flexDirection: "row", gap: spacing.sm, minHeight: 44 },
    check: { color: colors.text, fontSize: typography.size.action },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
    chip: {
      alignItems: "center",
      borderColor: colors.border,
      borderRadius: radii.md,
      borderWidth: 1,
      justifyContent: "center",
      minHeight: 44,
      paddingHorizontal: spacing.md
    },
    chipText: { color: colors.text, fontSize: typography.size.body },
    problem: { gap: spacing.md },
    error: { color: colors.error, fontSize: typography.size.body, fontWeight: typography.weight.bold },
    primaryButton: { ...button, backgroundColor: colors.accent },
    primaryButtonText: { color: colors.onAccent, fontSize: typography.size.body, fontWeight: typography.weight.bold },
    secondaryButton: { ...button, borderColor: colors.border, borderWidth: 1 },
    secondaryButtonText: { color: colors.text, fontSize: typography.size.body, fontWeight: typography.weight.bold },
    deleteButton: { ...button, borderColor: colors.error, borderWidth: 1 },
    deleteButtonText: { color: colors.error, fontSize: typography.size.body, fontWeight: typography.weight.bold },
    buttonDisabled: { opacity: 0.5 },
    pressed: { opacity: 0.7 }
  });
}
