import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  StyleSheet,
  Text,
  View
} from "react-native";
import { useTranslation } from "react-i18next";

import { MeadToolsApiError } from "@meadtools/api-client";
import {
  projectBrewOverview,
  projectBrewTimeline,
  projectBrewView,
  type BrewTimelineItem
} from "@meadtools/brew-domain";
import { brewQrUrl, isBrewLinkId } from "@meadtools/brew-domain/links";
import { activeStageWarnings } from "@meadtools/brew-domain/stage-flow";
import { toBrix } from "@meadtools/core/gravity";
import { L_TO_VOLUME, type VolumeUnit } from "@meadtools/core/recipe";
import {
  colorThemes,
  radii,
  spacing,
  typography
} from "@meadtools/design-tokens";

import { Button } from "@/components/button";
import { isConnectionError as isConnectionFailure } from "@/api/errors";
import { WARNING_KEYS } from "@/brews/stage-guidance";
import { roundAmountText } from "@/brews/display-amount";
import { brewVolumeUnit } from "@/brews/stage-panel-data";
import { StagePanel } from "@/brews/stage-panels";
import { BrewCharts } from "@/brews/brew-charts";
import {
  BrewActionRow,
  BrewIconButton,
  BrewQuickAction,
  BREW_TABS,
  BrewTabs,
  BrewPassedReminders,
  BrewWarnings,
  type BrewTab
} from "@/brews/brew-detail-ui";
import {
  BrewCover,
  BrewPhotos,
  useRefreshBrewPhotos
} from "@/brews/brew-photos";
import {
  BrewTimelineSummary,
  timelineStyles
} from "@/brews/brew-timeline-summary";
import {
  BrewContainers,
  useRefreshBrewContainers
} from "@/brews/brew-containers";
import { Pressable } from "@/components/pressable";
import { RecipeSnapshotStatus } from "@/components/recipe-snapshot-status";
import { useThemeColors } from "@/hooks/useThemeColors";
import {
  useBrewReminders,
  useCancelBrewRemindersWhen,
  useDismissRecentReminder,
  useRecentBrewReminders
} from "@/reminders/use-brew-reminders";
import { useNutrientReminders } from "@/reminders/use-nutrient-reminders";
import { DevOutboxPanel } from "@/outbox/dev-outbox-panel";
import {
  useBrewEntryOutbox,
  useBrewEntryOutboxRecords
} from "@/outbox/entry-outbox-provider";
import {
  effectiveStage,
  hasPendingStageChange,
  stageContextFor
} from "@/outbox/stage-change";
import {
  mergeTimelineWithOutbox,
  recordsDiscardedWith,
  unsentCount,
  type DeliveryTone,
  type TimelineRow
} from "@/outbox/timeline-delivery";
import { publicWebOrigin } from "@/config/api";
import { openWebPageInApp } from "@/linking/web-page";
import { useApiClient, useSession } from "@/providers/app-providers";
import { useScrollContentWidth } from "@/layout/use-content-width";
import { numberFormat } from "@/number-format";

export default function BrewScreen() {
  const contentWidth = useScrollContentWidth("readable", spacing.lg);
  // `nutrient`: a tapped nutrient reminder, whose addition opens once the brew loads.
  const { id, nutrient: nutrientParam } = useLocalSearchParams<{
    id: string;
    nutrient?: string;
  }>();
  const { colors } = useThemeColors();
  const styles = createStyles(colors);
  const { t, i18n } = useTranslation();
  const apiClient = useApiClient();
  const { session, signOut } = useSession();
  const brewQuery = useQuery({
    queryKey: ["brew", session?.id, id],
    queryFn: () => apiClient.getBrew(id),
    enabled: Boolean(session && id)
  });
  const refreshPhotos = useRefreshBrewPhotos(id);
  const refreshContainers = useRefreshBrewContainers(id);
  const apiError =
    brewQuery.error instanceof MeadToolsApiError ? brewQuery.error : null;
  const isConnectionError = isConnectionFailure(brewQuery.error);
  const hideStaleBrew =
    brewQuery.isError &&
    apiError !== null &&
    [401, 403, 404].includes(apiError.status);
  const brew = useMemo(
    () =>
      brewQuery.data && !hideStaleBrew ? projectBrewView(brewQuery.data) : null,
    [brewQuery.data, hideStaleBrew]
  );
  const overview = useMemo(
    () => (brew ? projectBrewOverview(brew) : null),
    [brew]
  );
  const timeline = useMemo(
    () => (brew ? projectBrewTimeline(brew) : []),
    [brew]
  );
  const [tab, setTab] = useState<BrewTab>("stage");
  const outbox = useBrewEntryOutbox();
  const outboxRecords = useBrewEntryOutboxRecords(id);
  const currentStage = brew ? effectiveStage(brew.stage, outboxRecords) : null;
  const stagePending = hasPendingStageChange(outboxRecords);
  // The current stage's open warnings, counting entries queued on this device.
  const stageWarnings = useMemo(
    () =>
      brewQuery.data && !hideStaleBrew && currentStage
        ? activeStageWarnings(
            currentStage,
            stageContextFor(brewQuery.data, outboxRecords)
          )
        : [],
    [brewQuery.data, currentStage, hideStaleBrew, outboxRecords]
  );
  const rows = useMemo(
    () => mergeTimelineWithOutbox(timeline, outboxRecords, brew?.stage ?? null),
    [brew?.stage, outboxRecords, timeline]
  );
  const unsent = unsentCount(rows);
  const number = numberFormat(i18n.language, { maximumFractionDigits: 1 });
  // Volumes in the stage card's unit, so both show the same number.
  const volumeUnit = useMemo(
    () =>
      (brewQuery.data
        ? brewVolumeUnit(brewQuery.data, outboxRecords)
        : "gal") as VolumeUnit,
    [brewQuery.data, outboxRecords]
  );
  const formatVolume = (liters: number | null) =>
    liters === null
      ? t("mobileBrews.notRecorded")
      : `${numberFormat(i18n.language, { maximumFractionDigits: 2 }).format(liters * (L_TO_VOLUME[volumeUnit] ?? 1))} ${t(`units.${volumeUnit}`, { defaultValue: volumeUnit })}`;

  function formatGravity(value: number | null, unit: "SG" | "BRIX") {
    if (value === null) return t("mobileBrews.notRecorded");
    if (unit === "BRIX") return `${number.format(toBrix(value))} °Bx`;
    return `${numberFormat(i18n.language, {
      minimumFractionDigits: 3,
      maximumFractionDigits: 3
    }).format(value)} SG`;
  }

  function metric(label: string, value: string) {
    return (
      <View style={styles.metric}>
        <Text style={styles.metricLabel}>{label}</Text>
        <Text style={styles.metricValue}>{value}</Text>
      </View>
    );
  }

  function toneColor(tone: DeliveryTone) {
    switch (tone) {
      case "pending":
        return colors.textMuted;
      case "warning":
        return colors.warning;
      case "error":
        return colors.error;
      case "success":
        return colors.success;
    }
  }

  function confirmDiscard(
    record: Extract<TimelineRow, { kind: "local" }>["record"]
  ) {
    Alert.alert(
      t("mobileBrews.delivery.discardTitle"),
      t("mobileBrews.delivery.discardBody"),
      [
        { text: t("mobileBrews.delivery.discardCancel"), style: "cancel" },
        {
          text: t("mobileBrews.delivery.discard"),
          style: "destructive",
          onPress: () => {
            // An OG's hidden nutrient basis goes with it.
            for (const discarded of recordsDiscardedWith(
              record,
              outboxRecords
            )) {
              void outbox?.discard(discarded.clientEntryId);
            }
          }
        }
      ]
    );
  }

  function renderDelivery(row: Extract<TimelineRow, { kind: "local" }>) {
    const { delivery, record } = row;
    return (
      <View style={styles.delivery}>
        <View accessibilityLiveRegion="polite" style={styles.deliveryStatus}>
          {delivery.busy ? (
            <ActivityIndicator color={colors.textMuted} size="small" />
          ) : (
            <View
              style={[
                styles.deliveryDot,
                { backgroundColor: toneColor(delivery.tone) }
              ]}
            />
          )}
          <Text style={styles.deliveryText}>
            {t(`mobileBrews.delivery.status.${delivery.message}`)}
          </Text>
        </View>
        {delivery.canRetry || delivery.canDiscard ? (
          <View style={styles.deliveryActions}>
            {delivery.canRetry ? (
              <Button
                label={t("mobileBrews.delivery.retry")}
                onPress={() => void outbox?.retry(record.clientEntryId)}
                small
              />
            ) : null}
            {delivery.canDiscard ? (
              <Button
                label={t("mobileBrews.delivery.discard")}
                onPress={() => confirmDiscard(record)}
                small
              />
            ) : null}
          </View>
        ) : null}
      </View>
    );
  }

  function renderTimelineRow({ item: row }: { item: TimelineRow }) {
    const item: BrewTimelineItem = row.item;
    const pressable = row.kind !== "local" && Boolean(outbox) && Boolean(brew);
    const content = (
      <>
        {/* Screen readers read an entry's summary as one item. Pressable rows
            already group their content; local rows keep their delivery
            buttons reachable outside the summary. */}
        <BrewTimelineSummary
          item={item}
          gravityUnit={brew?.gravity_unit_preference ?? "SG"}
          accessible={!pressable}
        />
        {row.kind === "local" ? renderDelivery(row) : null}
      </>
    );
    if (!pressable || !brew) {
      return (
        <View
          style={[
            styles.timelineRow,
            row.kind === "local" && styles.timelineRowLocal
          ]}
        >
          {content}
        </View>
      );
    }
    // Saved entries open the online edit screen.
    return (
      <Pressable
        accessibilityHint={t("mobileBrews.editEntry.openHint")}
        accessibilityRole="button"
        onPress={() => {
          const params = { brewId: brew.id, entryId: item.id };
          if (item.type === "PACKAGING")
            router.push({ pathname: "/bottling", params });
          else router.push({ pathname: "/edit-entry", params });
        }}
        style={({ pressed }) => [styles.timelineRow, pressed && styles.pressed]}
      >
        {content}
      </Pressable>
    );
  }

  const brewGone = apiError?.status === 404 && !isMissingUserError(apiError);
  const finished =
    currentStage === "COMPLETE" ||
    brewQuery.data?.stage === "COMPLETE" ||
    Boolean(brewQuery.data?.end_date);
  // A finished or deleted brew has nothing left to remind anyone about.
  useCancelBrewRemindersWhen(
    id ?? "",
    Boolean(id) && (brewGone || (finished && !hideStaleBrew))
  );
  const reminderCount = useBrewReminders(id ?? "").data?.length ?? 0;
  // Custom reminders that went off and haven't been dismissed, oldest first.
  const recentReminders = useRecentBrewReminders(id ?? "").data;
  const firedReminders = useMemo(
    () =>
      (recentReminders ?? [])
        .filter((reminder) => !reminder.nutrient)
        .reverse(),
    [recentReminders]
  );
  const dismissReminder = useDismissRecentReminder(id ?? "");
  // Drops nutrient reminders once their addition is logged, and lists the ones due.
  const nutrientReminders = useNutrientReminders(
    hideStaleBrew ? undefined : brewQuery.data,
    outboxRecords
  );
  const nutrientRows = nutrientReminders.rows;
  const loadedBrewId = brew?.id;
  const loadedBrewName = brew?.name ?? "";
  const loggable =
    Boolean(outbox) && currentStage !== null && currentStage !== "COMPLETE";
  useEffect(() => {
    if (!nutrientParam || !loadedBrewId || !currentStage) return;
    router.setParams({ nutrient: undefined });
    const index = Number(nutrientParam);
    // Already logged (or the plan changed): the brew itself is the answer.
    if (
      !loggable ||
      nutrientRows.find((row) => row.index === index)?.status !== "available"
    )
      return;
    router.push({
      pathname: "/add-entry",
      params: {
        brewId: loadedBrewId,
        name: loadedBrewName,
        stage: currentStage,
        type: "ADDITION",
        planned: "1",
        row: `nutrient:${index}`
      }
    });
  }, [
    currentStage,
    loadedBrewId,
    loadedBrewName,
    loggable,
    nutrientParam,
    nutrientRows
  ]);

  if (!brew || !overview) {
    const status = apiError?.status ?? null;
    const errorBody = apiError?.body ?? null;
    const isMissingUser =
      status === 404 &&
      errorBody !== null &&
      typeof errorBody === "object" &&
      "error" in errorBody &&
      errorBody.error === "User not found";
    const isSessionError = status === 401 || status === 403 || isMissingUser;
    const isNotFound = !id || (status === 404 && !isMissingUser);
    const titleKey = isSessionError
      ? "mobileBrews.sessionExpiredTitle"
      : isNotFound
        ? "mobileBrews.notFoundTitle"
        : isConnectionError
          ? "mobileBrews.offlineTitle"
          : "mobileBrews.detailError";
    const bodyKey = isSessionError
      ? "mobileBrews.sessionExpiredBody"
      : isNotFound
        ? "mobileBrews.notFoundBody"
        : isConnectionError
          ? "mobileBrews.offlineBody"
          : "mobileBrews.errorBody";
    return (
      <View style={styles.status}>
        {brewQuery.isPending && brewQuery.isFetching ? (
          <>
            <ActivityIndicator color={colors.accent} />
            <Text style={styles.muted}>{t("mobileBrews.detailLoading")}</Text>
          </>
        ) : (
          <>
            <Text accessibilityRole="alert" style={styles.heading}>
              {t(titleKey)}
            </Text>
            <Text style={styles.statusBody}>{t(bodyKey)}</Text>
            {isNotFound && isBrewLinkId(id) ? (
              // Another brewer's public brew, reached by its QR code or link:
              // the website shows it.
              <Button
                accessibilityRole="link"
                label={t("mobileBrews.qr.openWebsite")}
                onPress={() =>
                  void openWebPageInApp(brewQrUrl(id, publicWebOrigin)).catch(
                    () => undefined
                  )
                }
                primary
              />
            ) : null}
            {!isNotFound ? (
              <Button
                label={t(
                  isSessionError
                    ? "mobileBrews.signInAgain"
                    : "mobileBrews.retry"
                )}
                onPress={() =>
                  void (isSessionError
                    ? signOut({ expired: true })
                    : brewQuery.refetch())
                }
                primary
              />
            ) : null}
          </>
        )}
      </View>
    );
  }

  const name =
    brew.name?.trim() || overview.recipeName || t("mobileBrews.untitled");
  const date = new Date(brew.start_date);
  const started = Number.isNaN(date.getTime())
    ? null
    : new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium" }).format(
        date
      );

  const completed = brew.stage === "COMPLETE" || Boolean(brew.end_date);
  const meta = [
    started ? t("mobileBrews.started", { date: started }) : null,
    brew.batch_number !== null
      ? t("mobileBrews.batch", { number: brew.batch_number })
      : null
  ]
    .filter(Boolean)
    .join(" · ");
  const canLog = Boolean(outbox) && currentStage !== "COMPLETE";

  const details = (
    <View style={styles.tabContent}>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.sectionHeading}>
          {t("mobileBrews.overview")}
        </Text>
        <View style={styles.metricGrid}>
          {metric(
            t("mobileBrews.currentVolume"),
            formatVolume(overview.currentVolumeLiters)
          )}
          {metric(
            t("mobileBrews.latestGravity"),
            formatGravity(overview.latestGravity, brew.gravity_unit_preference)
          )}
          {metric(
            t("mobileBrews.targetVolume"),
            formatVolume(overview.targetVolumeLiters)
          )}
          {metric(
            t("mobileBrews.targetOg"),
            formatGravity(overview.targetOg, brew.gravity_unit_preference)
          )}
          {metric(
            t("mobileBrews.targetFg"),
            formatGravity(overview.targetFg, brew.gravity_unit_preference)
          )}
        </View>
      </View>

      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.sectionHeading}>
          {t("brews.recipe")}
        </Text>
        <Text style={styles.recipeName}>
          {overview.recipeName ?? t("noRecipe")}
        </Text>
        {overview.ingredients.length > 0 ? (
          <>
            <Text style={styles.sectionHeading}>
              {t("mobileBrews.ingredients")}
            </Text>
            {overview.ingredients.map((ingredient) => (
              <View key={ingredient.id} style={styles.ingredientRow}>
                <Text style={styles.ingredientName}>{ingredient.name}</Text>
                <Text style={styles.muted}>
                  {roundAmountText(`${ingredient.amount} ${ingredient.unit}`, i18n.language)}
                </Text>
              </View>
            ))}
          </>
        ) : overview.recipeName ? (
          // Without a linked recipe, "No recipe linked." already says it.
          <Text style={styles.muted}>
            {t("mobileBrews.recipeDetailsUnavailable")}
          </Text>
        ) : null}
        <RecipeSnapshotStatus brew={brew} />
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            router.push({
              pathname: "/cost-summary",
              params: { brewId: brew.id, name }
            })
          }
          style={({ pressed }) => [styles.linkRow, pressed && styles.pressed]}
        >
          <Text style={styles.linkRowText}>
            {t("inventoryCosts.brewTitle")}
          </Text>
          <Text importantForAccessibility="no" style={styles.muted}>
            ›
          </Text>
        </Pressable>
      </View>

      {/* As on the web: containers follow the brew's summaries. */}
      <BrewContainers
        brewId={brew.id}
        stage={brew.stage}
        completed={completed}
      />
      {__DEV__ ? (
        <DevOutboxPanel
          brewId={brew.id}
          serverEntryIds={brew.entries.map((entry) => entry.id)}
        />
      ) : null}
    </View>
  );

  const tabContent =
    tab === "charts" ? (
      <View style={styles.tabContent}>
        {brewQuery.data ? (
          <BrewCharts brew={brewQuery.data} records={outboxRecords} />
        ) : null}
      </View>
    ) : tab === "photos" ? (
      <View style={styles.tabContent}>
        <BrewPhotos brewId={brew.id} />
      </View>
    ) : tab === "details" ? (
      details
    ) : null;

  return (
    <FlatList
      data={tab === "timeline" ? rows : []}
      keyExtractor={(row) => row.key}
      renderItem={renderTimelineRow}
      ItemSeparatorComponent={TimelineSeparator}
      onLayout={contentWidth.onLayout}
      contentContainerStyle={[styles.content, contentWidth.style]}
      contentInsetAdjustmentBehavior="automatic"
      onRefresh={() => {
        void brewQuery.refetch();
        void refreshPhotos();
        void refreshContainers();
      }}
      refreshing={brewQuery.isRefetching}
      ListHeaderComponent={
        <View style={styles.timelineHeader}>
          {brewQuery.isError ? (
            <View accessibilityRole="alert" style={styles.errorBanner}>
              <Text style={styles.sectionHeading}>
                {t(
                  isConnectionError
                    ? "mobileBrews.offlineTitle"
                    : "mobileBrews.detailError"
                )}
              </Text>
              <Text style={styles.statusBody}>
                {t(
                  isConnectionError
                    ? "mobileBrews.offlineBody"
                    : "mobileBrews.errorBody"
                )}
              </Text>
              <Button
                label={t("mobileBrews.retry")}
                onPress={() => void brewQuery.refetch()}
                primary
              />
            </View>
          ) : null}

          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Text accessibilityRole="header" style={styles.title}>
                {name}
              </Text>
              <View style={styles.headerIcons}>
                <BrewIconButton
                  icon={{ ios: "qrcode", android: "qr_code_2" }}
                  label={t("brews.qr.action")}
                  onPress={() =>
                    router.push({
                      pathname: "/brew-qr",
                      params: { brewId: brew.id }
                    })
                  }
                />
                <BrewIconButton
                  icon={{ ios: "slider.horizontal.3", android: "tune" }}
                  label={t("mobileBrews.settings.action")}
                  onPress={() =>
                    router.push({
                      pathname: "/brew-settings",
                      params: { brewId: brew.id }
                    })
                  }
                />
              </View>
            </View>
            <View style={styles.stageRow}>
              <Text style={styles.stage}>{t(`brewStage.${currentStage}`)}</Text>
              {stagePending ? (
                <Text style={styles.muted}>
                  {t("mobileBrews.changeStage.pending")}
                </Text>
              ) : null}
              {meta ? <Text style={styles.muted}>{meta}</Text> : null}
            </View>
          </View>

          {/* As on the web: the cover follows the brew's header. */}
          <BrewCover brewId={brew.id} />

          {outbox ? (
            <BrewActionRow>
              {canLog ? (
                <Button
                  grow
                  primary
                  label={t("mobileBrews.addEntry.action")}
                  onPress={() =>
                    router.push({
                      pathname: "/add-entry",
                      params: {
                        brewId: brew.id,
                        name,
                        unit: brew.gravity_unit_preference,
                        stage: currentStage
                      }
                    })
                  }
                />
              ) : null}
              <Button
                grow
                label={t("mobileBrews.changeStage.action")}
                onPress={() =>
                  router.push({
                    pathname: "/change-stage",
                    params: { brewId: brew.id, name }
                  })
                }
              />
            </BrewActionRow>
          ) : null}
          <BrewActionRow>
            <BrewQuickAction
              icon={{
                ios: "gauge.with.dots.needle.50percent",
                android: "speed"
              }}
              label={t("mobileBrews.quick.readings")}
              onPress={() =>
                router.push({
                  pathname: "/hydrometer-readings",
                  params: { brewId: brew.id }
                })
              }
            />
            {!completed || reminderCount > 0 ? (
              <BrewQuickAction
                icon={{ ios: "bell", android: "notifications" }}
                label={
                  reminderCount > 0
                    ? t("mobileReminders.actionCount", { count: reminderCount })
                    : t("mobileReminders.action")
                }
                onPress={() =>
                  router.push({
                    pathname: "/brew-reminders",
                    params: { brewId: brew.id, name }
                  })
                }
              />
            ) : null}
            {canLog ? (
              <BrewQuickAction
                icon={{ ios: "checklist", android: "checklist" }}
                label={t("mobileBrews.quick.planned")}
                onPress={() =>
                  router.push({
                    pathname: "/add-entry",
                    params: {
                      brewId: brew.id,
                      name,
                      stage: currentStage,
                      type: "ADDITION",
                      planned: "1"
                    }
                  })
                }
              />
            ) : null}
          </BrewActionRow>

          <BrewPassedReminders
            count={
              firedReminders.length +
              (canLog ? nutrientReminders.due.length : 0)
            }
          >
            {canLog
              ? nutrientReminders.due.map((reminder) => {
                  const index = reminder.nutrient!.index;
                  return (
                    <View key={reminder.id} style={styles.dueNotice}>
                      <Text style={styles.dueTitle}>
                        {t("mobileReminders.nutrient.dueTitle", { index })}
                      </Text>
                      <Text style={styles.dueBody}>{reminder.note}</Text>
                      <View style={styles.dueActions}>
                        <Button
                          label={t("mobileReminders.nutrient.logAddition", {
                            index
                          })}
                          onPress={() =>
                            router.push({
                              pathname: "/add-entry",
                              params: {
                                brewId: brew.id,
                                name,
                                stage: currentStage,
                                type: "ADDITION",
                                planned: "1",
                                row: `nutrient:${index}`
                              }
                            })
                          }
                          primary
                        />
                        <Pressable
                          accessibilityLabel={t("mobileReminders.dismissA11y", {
                            reminder: reminder.note
                          })}
                          accessibilityRole="button"
                          onPress={() => dismissReminder(reminder.id)}
                          style={({ pressed }) => [
                            styles.dueDismiss,
                            pressed && styles.pressed
                          ]}
                        >
                          <Text style={styles.dueDismissText}>
                            {t("mobileReminders.dismiss")}
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  );
                })
              : null}
            {firedReminders.map((reminder) => {
              const when = new Intl.DateTimeFormat(i18n.language, {
                dateStyle: "medium",
                timeStyle: "short"
              }).format(reminder.at);
              return (
                <View key={reminder.id} style={styles.dueNotice}>
                  <Text style={styles.dueTitle}>
                    {t("mobileReminders.firedTitle", { when })}
                  </Text>
                  <Text style={styles.dueBody}>
                    {reminder.note || t("mobileReminders.noNote")}
                  </Text>
                  <Pressable
                    accessibilityLabel={t("mobileReminders.dismissA11y", {
                      reminder: when
                    })}
                    accessibilityRole="button"
                    onPress={() => dismissReminder(reminder.id)}
                    style={({ pressed }) => [
                      styles.dueDismiss,
                      pressed && styles.pressed
                    ]}
                  >
                    <Text style={styles.dueDismissText}>
                      {t("mobileReminders.dismiss")}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </BrewPassedReminders>
          <BrewWarnings
            warnings={stageWarnings.map((warning) => t(WARNING_KEYS[warning]))}
          />

          {unsent > 0 && tab !== "timeline" ? (
            // Unsent entries are retried from the timeline, which may be behind another tab.
            <Pressable
              accessibilityRole="button"
              onPress={() => setTab("timeline")}
              style={({ pressed }) => [
                styles.unsent,
                pressed && styles.pressed
              ]}
            >
              <Text style={styles.unsentText}>
                {t("mobileBrews.unsent", { count: unsent })}
              </Text>
              <Text style={styles.unsentAction}>
                {t("mobileBrews.viewUnsent")}
              </Text>
            </Pressable>
          ) : null}

          <BrewTabs tabs={BREW_TABS} value={tab} onChange={setTab} />

          {brewQuery.data && currentStage ? (
            // Hidden rather than removed behind another tab, so its open sections
            // and typed amounts are kept.
            <View style={tab !== "stage" && styles.hidden}>
              <StagePanel
                brew={brewQuery.data}
                stage={currentStage}
                records={outboxRecords}
                name={name}
              />
            </View>
          ) : null}
        </View>
      }
      ListEmptyComponent={
        tab === "timeline" ? (
          <View style={styles.card}>
            <Text style={styles.muted}>{t("mobileBrews.timeline.empty")}</Text>
          </View>
        ) : null
      }
      ListFooterComponent={tabContent}
    />
  );
}

function createStyles(colors: typeof colorThemes.light) {
  return StyleSheet.create({
    // No gap here: timeline rows are spaced by their separator.
    content: {
      padding: spacing.lg,
      backgroundColor: colors.background
    },
    header: { gap: spacing.sm },
    titleRow: {
      alignItems: "flex-start",
      flexDirection: "row",
      gap: spacing.sm
    },
    title: {
      color: colors.text,
      flex: 1,
      fontSize: typography.size.title,
      fontWeight: typography.weight.bold
    },
    headerIcons: { flexDirection: "row", gap: spacing.sm },
    hidden: { display: "none" },
    tabContent: { gap: spacing.lg },
    linkRow: {
      alignItems: "center",
      borderColor: colors.border,
      borderTopWidth: 1,
      flexDirection: "row",
      gap: spacing.md,
      minHeight: 44,
      paddingTop: spacing.sm
    },
    linkRowText: {
      color: colors.text,
      flex: 1,
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold
    },
    status: {
      alignItems: "center",
      flex: 1,
      justifyContent: "center",
      gap: spacing.md,
      padding: spacing.xl,
      backgroundColor: colors.background
    },
    heading: {
      color: colors.text,
      fontSize: typography.size.title,
      fontWeight: typography.weight.bold
    },
    statusBody: {
      color: colors.textMuted,
      fontSize: typography.size.body,
      textAlign: "center"
    },
    errorBanner: {
      alignItems: "center",
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.lg,
      borderWidth: 1,
      gap: spacing.md,
      padding: spacing.lg
    },
    stage: {
      alignSelf: "flex-start",
      color: colors.onAccent,
      backgroundColor: colors.accent,
      borderRadius: radii.round,
      overflow: "hidden",
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm
    },
    muted: { color: colors.textMuted, fontSize: typography.size.body },
    card: {
      borderColor: colors.border,
      borderRadius: radii.lg,
      borderWidth: 1,
      backgroundColor: colors.surface,
      gap: spacing.md,
      padding: spacing.lg
    },
    sectionHeading: {
      color: colors.text,
      fontSize: typography.size.action,
      fontWeight: typography.weight.bold
    },
    metricGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
    metric: { minWidth: "45%", flexGrow: 1, gap: spacing.xs },
    metricLabel: { color: colors.textMuted, fontSize: typography.size.caption },
    metricValue: {
      color: colors.text,
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold
    },
    recipeName: { color: colors.text, fontSize: typography.size.body },
    ingredientRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      gap: spacing.md
    },
    ingredientName: {
      color: colors.text,
      flex: 1,
      fontSize: typography.size.body
    },
    timelineHeader: { gap: spacing.md, marginBottom: spacing.md },
    timelineRow: timelineStyles(colors).row,
    retryButton: {
      borderRadius: radii.md,
      backgroundColor: colors.accent,
      paddingHorizontal: spacing.xl,
      paddingVertical: spacing.md
    },
    retryText: { color: colors.onAccent, fontWeight: typography.weight.bold },
    unsent: {
      alignItems: "center",
      borderColor: colors.warning,
      borderRadius: 8,
      borderWidth: 1,
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.sm,
      justifyContent: "space-between",
      minHeight: 44,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm
    },
    unsentText: {
      color: colors.text,
      flexShrink: 1,
      fontSize: typography.size.body
    },
    unsentAction: {
      color: colors.accent,
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold
    },
    dueNotice: {
      alignItems: "flex-start",
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      gap: spacing.sm,
      paddingTop: spacing.md
    },
    dueTitle: {
      color: colors.text,
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold
    },
    dueBody: { color: colors.text, fontSize: typography.size.body },
    dueActions: {
      alignItems: "center",
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.md
    },
    dueDismiss: {
      borderColor: colors.border,
      borderRadius: radii.md,
      borderWidth: 1,
      paddingHorizontal: spacing.xl,
      paddingVertical: spacing.md
    },
    dueDismissText: { color: colors.text, fontWeight: typography.weight.bold },
    pressed: { opacity: 0.7 },
    stageRow: {
      alignItems: "center",
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.sm
    },
    timelineRowLocal: { borderStyle: "dashed" },
    delivery: { gap: spacing.sm, marginTop: spacing.xs },
    deliveryStatus: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.sm
    },
    deliveryDot: { borderRadius: radii.round, height: 10, width: 10 },
    deliveryText: {
      color: colors.text,
      flex: 1,
      fontSize: typography.size.caption,
      fontWeight: typography.weight.bold
    },
    deliveryActions: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.sm
    },
    deliveryButton: {
      borderColor: colors.border,
      borderRadius: radii.md,
      borderWidth: 1,
      minHeight: 40,
      justifyContent: "center",
      paddingHorizontal: spacing.md
    },
    deliveryButtonText: {
      color: colors.text,
      fontSize: typography.size.caption,
      fontWeight: typography.weight.bold
    }
  });
}

const separatorStyles = StyleSheet.create({ timeline: { height: spacing.sm } });

// A stable component type, so separators are not remounted on every render.
function TimelineSeparator() {
  return <View style={separatorStyles.timeline} />;
}

/** The server's 404 for a signed-in account that no longer exists. */
function isMissingUserError(error: MeadToolsApiError) {
  const body = error.body;
  return (
    body !== null &&
    typeof body === "object" &&
    "error" in body &&
    body.error === "User not found"
  );
}
