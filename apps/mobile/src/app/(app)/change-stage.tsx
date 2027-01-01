import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  View
} from "react-native";
import { useTranslation } from "react-i18next";

import {
  STAGE_FLOW,
  activeStageWarnings,
  stageChecklist,
  stageMoveDecision,
  stagePrerequisites,
  trackerStage,
  type TrackerStage
} from "@meadtools/brew-domain/stage-flow";
import {
  colorThemes,
  radii,
  spacing,
  typography
} from "@meadtools/design-tokens";

import { isConnectionError } from "@/api/errors";
import { Button } from "@/components/button";
import {
  ContainerEditor,
  containerErrorKey,
  saveBrewContainers,
  useBrewContainerData,
  useContainerDraft
} from "@/brews/brew-containers";
import {
  PREREQUISITE_KEYS,
  WARNING_KEYS,
  prerequisiteRoute
} from "@/brews/stage-guidance";
import { Pressable } from "@/components/pressable";
import { useCloseScreen } from "@/hooks/use-close-screen";
import { useThemeColors } from "@/hooks/useThemeColors";
import {
  useBrewEntryOutbox,
  useBrewEntryOutboxRecords
} from "@/outbox/entry-outbox-provider";
import {
  buildStageChangeInput,
  effectiveStage,
  hasPendingStageChange,
  stageContextFor
} from "@/outbox/stage-change";
import { useApiClient, useSession } from "@/providers/app-providers";
import { useScrollContentWidth } from "@/layout/use-content-width";
import {
  useNutrientReminderOffer,
  useNutrientRows
} from "@/reminders/use-nutrient-reminders";

export default function ChangeStageScreen() {
  const contentWidth = useScrollContentWidth("readable", spacing.xl);
  const params = useLocalSearchParams<{ brewId: string; name?: string }>();
  const brewId = params.brewId ?? "";
  const { colors } = useThemeColors();
  const styles = createStyles(colors);
  const { t } = useTranslation();
  const apiClient = useApiClient();
  const { session } = useSession();
  const outbox = useBrewEntryOutbox();
  const records = useBrewEntryOutboxRecords(brewId);
  const [saving, setSaving] = useState<TrackerStage | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [containerError, setContainerError] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const closeScreen = useCloseScreen();
  const containerData = useBrewContainerData(brewId);
  const containerDraft = useContainerDraft(brewId, containerData);

  // Shares the brew detail query, so the cached brew is used while offline.
  const brewQuery = useQuery({
    queryKey: ["brew", session?.id, brewId],
    queryFn: () => apiClient.getBrew(brewId),
    enabled: Boolean(session && brewId)
  });
  const brew = brewQuery.data;
  const nutrientRows = useNutrientRows(brew, records);
  const offerNutrientReminders = useNutrientReminderOffer();

  if (!outbox || !brewId) {
    return (
      <View style={styles.centered}>
        <Text accessibilityRole="alert" style={styles.body}>
          {t("mobileBrews.changeStage.unavailable")}
        </Text>
      </View>
    );
  }
  if (!brew) {
    return (
      <View style={styles.centered}>
        {brewQuery.isError ? (
          <>
            <Text accessibilityRole="alert" style={styles.body}>
              {t(
                isConnectionError(brewQuery.error)
                  ? "mobileBrews.offlineBody"
                  : "mobileBrews.errorBody"
              )}
            </Text>
            <Button
              busy={brewQuery.isFetching}
              label={t("mobileBrews.retry")}
              onPress={() => void brewQuery.refetch()}
              primary
            />
          </>
        ) : (
          <ActivityIndicator color={colors.accent} />
        )}
      </View>
    );
  }

  const current = effectiveStage(brew.stage, records);
  const pending = hasPendingStageChange(records);
  const context = stageContextFor(brew, records);
  const brewName = params.name;
  // Like the web's stage dialogs, Premium accounts can change containers with
  // the move. The server takes containers only with an online stage change,
  // not a queued one, so this needs a connection and no queued stage change.
  const showContainers =
    containerData.online &&
    containerData.canManage &&
    !pending &&
    trackerStage(current) !== "COMPLETE";

  async function save(to: TrackerStage) {
    setSaving(to);
    setSaveFailed(false);
    setContainerError(null);
    // Completing releases every container, so a draft never goes with it.
    const containers =
      showContainers && to !== "COMPLETE" ? containerDraft.change() : undefined;
    const measuredAt = new Date();
    try {
      if (containers) {
        await saveBrewContainers(apiClient, queryClient, session?.id, brewId, {
          stage: to,
          containers,
          stage_change_datetime: measuredAt.toISOString()
        });
      } else {
        await outbox!.enqueue(
          buildStageChangeInput({ brewId, to, from: current, measuredAt })
        );
      }
      closeScreen();
      if (to === "PRIMARY") {
        void offerNutrientReminders({
          brew: brew!,
          brewName:
            brewName ||
            brew!.name?.trim() ||
            brew!.recipe_name ||
            t("mobileBrews.untitled"),
          rows: nutrientRows,
          anchor: measuredAt
        });
      }
    } catch (error) {
      if (containers) setContainerError(t(containerErrorKey(error)));
      else setSaveFailed(true);
      setSaving(null);
    }
  }

  function confirm(to: TrackerStage) {
    const stageName = t(`brewStage.${to}`);
    const body = t(
      to === "COMPLETE"
        ? "mobileBrews.changeStage.confirmCompleteBody"
        : "mobileBrews.changeStage.confirmBody"
    );
    // Like the web's Move to Secondary review, leaving primary repeats
    // primary's open warnings. They never block the move.
    const warnings =
      trackerStage(current) === "PRIMARY" && to === "SECONDARY"
        ? activeStageWarnings(current, context)
        : [];
    const message = warnings.length
      ? `${body}\n\n${t("brews.warnings")}:\n${warnings.map((warning) => `• ${t(WARNING_KEYS[warning])}`).join("\n")}`
      : body;
    Alert.alert(
      t("mobileBrews.changeStage.confirmTitle", { stage: stageName }),
      message,
      [
        { text: t("mobileBrews.changeStage.cancel"), style: "cancel" },
        {
          text: t("mobileBrews.changeStage.confirm"),
          onPress: () => void save(to)
        }
      ]
    );
  }

  const shownChecklists = new Set<string>();

  function blockedRow(stage: TrackerStage, repeated: boolean) {
    // Later stages blocked by the same prerequisites point back to the list
    // above instead of repeating it, like the web stage path.
    if (repeated) {
      return (
        <View accessible key={stage} style={[styles.row, styles.rowBlocked]}>
          <Text style={styles.stageName}>{t(`brewStage.${stage}`)}</Text>
          <Text style={styles.hint}>{t("brews.prereqsNotMet")}</Text>
        </View>
      );
    }
    const checklist = stageChecklist(stage, current, context);
    return (
      <View key={stage} style={[styles.row, styles.rowBlocked]}>
        <Text style={styles.stageName}>{t(`brewStage.${stage}`)}</Text>
        <Text style={styles.needs}>{t("brews.requiredBeforeMoving")}</Text>
        <View accessibilityRole="list" style={styles.checklist}>
          {checklist.map(({ prerequisite, met }) => {
            const keys = PREREQUISITE_KEYS[prerequisite];
            const route = met
              ? null
              : prerequisiteRoute(prerequisite, {
                  id: brewId,
                  name: brewName,
                  stage: current,
                  gravityUnit: brew!.gravity_unit_preference
                });
            const status = t(
              met
                ? "mobileBrews.changeStage.done"
                : "mobileBrews.changeStage.missing"
            );
            return (
              <View key={prerequisite} style={styles.checkItem}>
                <View
                  accessible
                  accessibilityLabel={`${t(keys.label)}, ${status}`}
                  style={styles.checkTop}
                >
                  <Text
                    style={[
                      styles.checkMark,
                      met ? styles.checkMet : styles.checkUnmet
                    ]}
                  >
                    {met ? "✓" : "○"}
                  </Text>
                  <Text
                    style={[styles.checkLabel, met && styles.checkLabelMet]}
                  >
                    {t(keys.label)}
                  </Text>
                </View>
                {!met ? <Text style={styles.hint}>{t(keys.hint)}</Text> : null}
                {route && keys.action ? (
                  <Button
                    disabled={saving !== null}
                    label={t(keys.action)}
                    onPress={() => router.push(route)}
                  />
                ) : null}
              </View>
            );
          })}
        </View>
      </View>
    );
  }

  return (
    <ScrollView
      onLayout={contentWidth.onLayout}
      contentContainerStyle={[styles.content, contentWidth.style]}
      contentInsetAdjustmentBehavior="automatic"
    >
      {params.name ? <Text style={styles.brewName}>{params.name}</Text> : null}
      {saveFailed ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {t("mobileBrews.changeStage.saveFailed")}
        </Text>
      ) : null}
      {containerError ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {containerError}
        </Text>
      ) : null}
      {showContainers ? (
        <ContainerEditor
          brewId={brewId}
          data={containerData}
          draft={containerDraft}
          disabled={saving !== null}
          stageHint
        />
      ) : null}

      <View accessibilityRole="list" style={styles.list}>
        {STAGE_FLOW.map((stage) => {
          const decision = stageMoveDecision(stage, current, context);
          const isCurrent = decision.isNoOp;
          if (!isCurrent && !decision.allowed) {
            const key = stagePrerequisites(stage, current).join();
            const repeated = shownChecklists.has(key);
            shownChecklists.add(key);
            return blockedRow(stage, repeated);
          }
          const disabled = isCurrent || saving !== null;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{
                disabled,
                selected: isCurrent,
                busy: saving === stage
              }}
              disabled={disabled}
              key={stage}
              onPress={() => confirm(stage)}
              style={({ pressed }) => [
                styles.row,
                isCurrent && styles.rowCurrent,
                pressed && styles.pressed
              ]}
            >
              <View style={styles.rowTop}>
                <Text
                  style={[
                    styles.stageName,
                    isCurrent && styles.stageNameCurrent
                  ]}
                >
                  {t(`brewStage.${stage}`)}
                </Text>
                {isCurrent ? (
                  <Text style={[styles.badge, styles.badgeCurrent]}>
                    {t(
                      pending
                        ? "mobileBrews.changeStage.pending"
                        : "mobileBrews.changeStage.current"
                    )}
                  </Text>
                ) : saving === stage ? (
                  <ActivityIndicator color={colors.accent} />
                ) : (
                  // Shows the row can be chosen, unlike the blocked stages.
                  <Text importantForAccessibility="no" style={styles.chevron}>
                    ›
                  </Text>
                )}
              </View>
              {isCurrent && current !== trackerStage(current) ? (
                <Text style={styles.hint}>{t(`brewStage.${current}`)}</Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>

      {!showContainers ? (
        <Pressable
          accessibilityRole="link"
          onPress={() => router.push("/inventory/equipment")}
          disabled={saving !== null}
        >
          <Text style={styles.hint}>
            {t("mobileBrews.changeStage.equipmentNote")}
          </Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

function createStyles(colors: typeof colorThemes.light) {
  return StyleSheet.create({
    content: {
      gap: spacing.lg,
      padding: spacing.xl,
      backgroundColor: colors.background,
      flexGrow: 1
    },
    centered: {
      alignItems: "center",
      flex: 1,
      gap: spacing.lg,
      justifyContent: "center",
      padding: spacing.xl,
      backgroundColor: colors.background
    },
    brewName: {
      color: colors.text,
      fontSize: typography.size.action,
      fontWeight: typography.weight.bold
    },
    body: {
      color: colors.text,
      fontSize: typography.size.body,
      textAlign: "center"
    },
    list: { gap: spacing.sm },
    row: {
      borderColor: colors.border,
      borderRadius: radii.lg,
      borderWidth: 1,
      backgroundColor: colors.surface,
      gap: spacing.xs,
      minHeight: 56,
      justifyContent: "center",
      padding: spacing.lg
    },
    rowCurrent: { borderColor: colors.accent, borderWidth: 2 },
    rowBlocked: { borderStyle: "dashed" },
    checklist: { gap: spacing.md, marginTop: spacing.xs },
    checkItem: { gap: spacing.xs },
    checkTop: {
      alignItems: "flex-start",
      flexDirection: "row",
      gap: spacing.sm
    },
    checkMark: {
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold,
      minWidth: 18
    },
    checkMet: { color: colors.success },
    checkUnmet: { color: colors.textMuted },
    checkLabel: { color: colors.text, flex: 1, fontSize: typography.size.body },
    checkLabelMet: { color: colors.textMuted },
    pressed: { opacity: 0.6 },
    rowTop: {
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "space-between",
      gap: spacing.md
    },
    chevron: { color: colors.textMuted, fontSize: typography.size.title },
    stageName: {
      color: colors.text,
      flex: 1,
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold
    },
    stageNameCurrent: { color: colors.text },
    badge: {
      borderRadius: radii.round,
      fontSize: typography.size.caption,
      overflow: "hidden",
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs
    },
    badgeCurrent: { backgroundColor: colors.accent, color: colors.onAccent },
    needs: {
      color: colors.text,
      fontSize: typography.size.caption,
      fontWeight: typography.weight.bold
    },
    hint: { color: colors.textMuted, fontSize: typography.size.caption },
    error: {
      color: colors.error,
      fontSize: typography.size.caption,
      fontWeight: typography.weight.bold
    }
  });
}
