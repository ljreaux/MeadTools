import { useCallback, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import {
  ActivityIndicator,
  Alert,
  AppState,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { useTranslation } from "react-i18next";

import { colorThemes, radii, spacing, typography } from "@meadtools/design-tokens";

import { DateTimeField } from "@/components/date-time-field";
import { Pressable } from "@/components/pressable";
import { useThemeColors } from "@/hooks/useThemeColors";
import { KeyboardInsetView } from "@/layout/keyboard-inset";
import { useScrollContentWidth } from "@/layout/use-content-width";
import { useBrewEntryOutboxRecords } from "@/outbox/entry-outbox-provider";
import { useApiClient, useSession } from "@/providers/app-providers";
import {
  deleteBrewReminder,
  dismissRecentReminders,
  notificationAccess,
  requestNotificationAccess,
  saveBrewReminder,
  type NotificationAccess
} from "@/reminders/brew-reminders";
import {
  defaultReminderTime,
  reminderProblem,
  REMINDER_NOTE_MAX,
  type BrewReminder,
  type ReminderProblem
} from "@/reminders/reminder-logic";
import {
  brewRemindersKey,
  useBrewReminders,
  useRecentBrewReminders,
  useReminderAccount
} from "@/reminders/use-brew-reminders";
import { useNutrientRows } from "@/reminders/use-nutrient-reminders";

type Draft = { at: Date; note: string; editing: BrewReminder | null };

export default function BrewRemindersScreen() {
  const params = useLocalSearchParams<{ brewId: string; name?: string }>();
  const brewId = params.brewId ?? "";
  // A link can reuse this screen for another brew; remounting drops the draft.
  return <BrewReminders brewId={brewId} fallbackName={params.name ?? ""} key={brewId} />;
}

function BrewReminders({ brewId, fallbackName }: { brewId: string; fallbackName: string }) {
  const contentWidth = useScrollContentWidth("readable", spacing.xl);
  const { colors } = useThemeColors();
  const styles = createStyles(colors);
  const { t, i18n } = useTranslation();
  const apiClient = useApiClient();
  const { session } = useSession();
  const account = useReminderAccount();
  const queryClient = useQueryClient();

  // Shares the brew detail query, so the screen opens from the cached brew.
  const brewQuery = useQuery({
    queryKey: ["brew", session?.id, brewId],
    queryFn: () => apiClient.getBrew(brewId),
    enabled: Boolean(session && brewId)
  });
  const brew = brewQuery.data;
  const brewName = brew?.name?.trim() || brew?.recipe_name || fallbackName || t("mobileBrews.untitled");
  const finished = brew ? brew.stage === "COMPLETE" || Boolean(brew.end_date) : false;

  const reminders = useBrewReminders(brewId);
  const recent = useRecentBrewReminders(brewId);
  const records = useBrewEntryOutboxRecords(brewId);
  const nutrientRows = useNutrientRows(brew, records);
  const openNutrientRows = nutrientRows.filter((row) => row.status === "available").length;
  const nutrientCount = (reminders.data ?? []).filter((reminder) => reminder.nutrient).length;
  const openNutrientForm = () => router.push({ pathname: "/nutrient-reminders", params: { brewId, name: brewName } });
  const [draft, setDraft] = useState<Draft>(() => ({ at: defaultReminderTime(new Date()), note: "", editing: null }));
  const [problem, setProblem] = useState<ReminderProblem | "denied" | "failed" | null>(null);
  const [access, setAccess] = useState<NotificationAccess | null>(null);

  // Read permission again on return from Settings, where it may have changed.
  useEffect(() => {
    const check = () => void notificationAccess().then(setAccess);
    check();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") check();
    });
    return () => subscription.remove();
  }, []);

  // Reminders that fired while the screen was away drop out of the list.
  const { refetch } = reminders;
  const { refetch: refetchRecent } = recent;
  useFocusEffect(
    useCallback(() => {
      void refetch();
      void refetchRecent();
    }, [refetch, refetchRecent])
  );

  const invalidate = () => queryClient.invalidateQueries({ queryKey: brewRemindersKey(account?.userId, brewId) });

  const save = useMutation({
    mutationFn: async () => {
      if (!account) throw new Error("Signed out");
      return saveBrewReminder(
        { account, brewId, brewName, note: draft.note, at: draft.at, replaces: draft.editing?.id },
        { fallbackBody: t("mobileReminders.fallbackBody"), channelName: t("mobileReminders.channelName") }
      );
    },
    onSettled: invalidate
  });
  const remove = useMutation({ mutationFn: deleteBrewReminder, onSettled: invalidate });
  const dismiss = useMutation({ mutationFn: (id: string) => dismissRecentReminders([id]), onSettled: invalidate });
  const busy = save.isPending || remove.isPending || dismiss.isPending;

  async function submit() {
    if (busy) return;
    const found = reminderProblem(draft, new Date());
    setProblem(found);
    if (found) return;
    const granted = await requestNotificationAccess();
    setAccess(granted);
    if (granted !== "granted") {
      setProblem("denied");
      return;
    }
    // The permission prompt can stay open past the chosen time.
    const late = reminderProblem(draft, new Date());
    if (late) {
      setProblem(late);
      return;
    }
    try {
      await save.mutateAsync();
      setDraft({ at: defaultReminderTime(new Date()), note: "", editing: null });
    } catch {
      setProblem("failed");
    }
  }

  function confirmDelete(reminder: BrewReminder) {
    Alert.alert(t("mobileReminders.deleteTitle"), formatWhen(reminder.at), [
      { text: t("cancel"), style: "cancel" },
      {
        text: t("mobileReminders.delete"),
        style: "destructive",
        onPress: () => {
          if (draft.editing?.id === reminder.id) {
            setDraft({ at: defaultReminderTime(new Date()), note: "", editing: null });
          }
          remove.mutate(reminder.id);
        }
      }
    ]);
  }

  function formatWhen(at: Date) {
    return new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium", timeStyle: "short" }).format(at);
  }

  const upcoming = reminders.data ?? [];
  const editing = draft.editing;

  return (
    <KeyboardInsetView style={styles.keyboardInset}>
      <ScrollView
        onLayout={contentWidth.onLayout}
        contentContainerStyle={[styles.content, contentWidth.style]}
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
      >
        <Text accessibilityRole="header" style={styles.title}>{brewName}</Text>
        <Text style={styles.hint}>{t("mobileReminders.deviceOnly")}</Text>

        {access === "denied" ? (
          <View accessibilityRole="alert" style={styles.notice}>
            <Text style={styles.body}>{t("mobileReminders.permissionDenied")}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => void Linking.openSettings()}
              style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
            >
              <Text style={styles.secondaryButtonText}>{t("mobileReminders.openSettings")}</Text>
            </Pressable>
          </View>
        ) : null}

        {!finished && (openNutrientRows > 0 || nutrientCount > 0) ? (
          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.sectionHeading}>{t("mobileReminders.nutrient.sectionHeading")}</Text>
            <Text style={styles.body}>
              {nutrientCount > 0
                ? t("mobileReminders.nutrient.sectionSet", { count: nutrientCount })
                : t("mobileReminders.nutrient.sectionOffer", { count: nutrientRows.length })}
            </Text>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={openNutrientForm}
              style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
            >
              <Text style={styles.secondaryButtonText}>
                {t(nutrientCount > 0 ? "mobileReminders.nutrient.change" : "mobileReminders.nutrient.setUp")}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {finished ? (
          <View style={styles.notice}>
            <Text style={styles.body}>{t("mobileReminders.finished")}</Text>
          </View>
        ) : (
          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.sectionHeading}>
              {t(editing ? "mobileReminders.editHeading" : "mobileReminders.addHeading")}
            </Text>
            <View style={styles.field}>
              <Text style={styles.label}>{t("mobileReminders.whenLabel")}</Text>
              <DateTimeField
                disabled={busy}
                label={t("mobileReminders.whenLabel")}
                onChange={(at) => {
                  setDraft((current) => ({ ...current, at }));
                  setProblem(null);
                }}
                value={draft.at}
              />
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>{t("mobileReminders.noteLabel")}</Text>
              <TextInput
                accessibilityLabel={t("mobileReminders.noteLabel")}
                editable={!busy}
                maxLength={REMINDER_NOTE_MAX}
                multiline
                onChangeText={(note) => {
                  setDraft((current) => ({ ...current, note }));
                  setProblem(null);
                }}
                placeholder={t("mobileReminders.notePlaceholder")}
                placeholderTextColor={colors.placeholder}
                style={[styles.input, styles.noteInput]}
                value={draft.note}
              />
            </View>
            {problem ? (
              <Text accessibilityRole="alert" style={styles.error}>
                {t(`mobileReminders.errors.${problem}`)}
              </Text>
            ) : null}
            <Pressable
              accessibilityLabel={t(editing ? "mobileReminders.saveChanges" : "mobileReminders.save")}
              accessibilityRole="button"
              accessibilityState={{ disabled: busy, busy: save.isPending }}
              disabled={busy}
              onPress={() => void submit()}
              style={({ pressed }) => [styles.primaryButton, busy && styles.buttonDisabled, pressed && styles.pressed]}
            >
              {save.isPending ? <ActivityIndicator color={colors.onAccent} /> : null}
              <Text style={styles.primaryButtonText}>
                {t(editing ? "mobileReminders.saveChanges" : "mobileReminders.save")}
              </Text>
            </Pressable>
            {editing ? (
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => {
                  setDraft({ at: defaultReminderTime(new Date()), note: "", editing: null });
                  setProblem(null);
                }}
                style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
              >
                <Text style={styles.secondaryButtonText}>{t("mobileReminders.cancelEdit")}</Text>
              </Pressable>
            ) : null}
          </View>
        )}

        <Text accessibilityRole="header" style={styles.sectionHeading}>{t("mobileReminders.upcoming")}</Text>
        {reminders.isPending ? (
          <ActivityIndicator color={colors.accent} />
        ) : upcoming.length === 0 ? (
          <Text style={styles.hint}>{t("mobileReminders.none")}</Text>
        ) : (
          upcoming.map((reminder) => (
            <View key={reminder.id} style={[styles.card, editing?.id === reminder.id && styles.cardSelected]}>
              <Text style={styles.label}>{formatWhen(reminder.at)}</Text>
              <Text style={styles.body}>{reminder.note || t("mobileReminders.noNote")}</Text>
              <View style={styles.rowActions}>
                {!finished ? (
                  <Pressable
                    accessibilityLabel={t("mobileReminders.editA11y", { when: formatWhen(reminder.at) })}
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={() => {
                      // Nutrient reminders are edited together, on their own form.
                      if (reminder.nutrient) {
                        openNutrientForm();
                        return;
                      }
                      setDraft({ at: reminder.at, note: reminder.note, editing: reminder });
                      setProblem(null);
                    }}
                    style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
                  >
                    <Text style={styles.secondaryButtonText}>{t("mobileReminders.edit")}</Text>
                  </Pressable>
                ) : null}
                <Pressable
                  accessibilityLabel={t("mobileReminders.deleteA11y", { when: formatWhen(reminder.at) })}
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => confirmDelete(reminder)}
                  style={({ pressed }) => [styles.deleteButton, pressed && styles.pressed]}
                >
                  <Text style={styles.deleteButtonText}>{t("mobileReminders.delete")}</Text>
                </Pressable>
              </View>
            </View>
          ))
        )}

        {recent.data?.length ? (
          <>
            <Text accessibilityRole="header" style={styles.sectionHeading}>{t("mobileReminders.recent")}</Text>
            <Text style={styles.hint}>{t("mobileReminders.recentHint")}</Text>
            {recent.data.map((reminder) => (
              <View key={reminder.id} style={styles.card}>
                <Text style={styles.label}>{formatWhen(reminder.at)}</Text>
                <Text style={styles.body}>{reminder.note || t("mobileReminders.noNote")}</Text>
                <View style={styles.rowActions}>
                  <Pressable
                    accessibilityLabel={t("mobileReminders.dismissA11y", { reminder: formatWhen(reminder.at) })}
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={() => dismiss.mutate(reminder.id)}
                    style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
                  >
                    <Text style={styles.secondaryButtonText}>{t("mobileReminders.dismiss")}</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </>
        ) : null}
      </ScrollView>
    </KeyboardInsetView>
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
    keyboardInset: { flex: 1 },
    content: { gap: spacing.lg, padding: spacing.xl },
    title: { color: colors.text, fontSize: typography.size.action, fontWeight: typography.weight.bold },
    sectionHeading: { color: colors.text, fontSize: typography.size.body, fontWeight: typography.weight.bold },
    field: { gap: spacing.sm },
    label: { color: colors.text, fontSize: typography.size.body, fontWeight: typography.weight.bold },
    body: { color: colors.text, fontSize: typography.size.body },
    hint: { color: colors.textMuted, fontSize: typography.size.caption },
    input: {
      backgroundColor: colors.background,
      borderColor: colors.border,
      borderRadius: radii.lg,
      borderWidth: 1,
      color: colors.text,
      fontSize: typography.size.body,
      minHeight: 48,
      paddingHorizontal: spacing.lg
    },
    noteInput: { minHeight: 88, paddingVertical: spacing.md, textAlignVertical: "top" },
    card: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.lg,
      borderWidth: 1,
      gap: spacing.md,
      padding: spacing.lg
    },
    cardSelected: { borderColor: colors.accent },
    notice: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.md,
      borderWidth: 1,
      gap: spacing.md,
      padding: spacing.md
    },
    error: { color: colors.error, fontSize: typography.size.body, fontWeight: typography.weight.bold },
    rowActions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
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
