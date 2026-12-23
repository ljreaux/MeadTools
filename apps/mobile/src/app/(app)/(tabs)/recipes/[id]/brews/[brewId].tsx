import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  View
} from "react-native";
import { useTranslation } from "react-i18next";

import type { PublicBrewDetailResponse } from "@meadtools/api-contract/contracts";
import { MeadToolsApiError } from "@meadtools/api-client";
import {
  projectBrewTimeline,
  type BrewTimelineItem
} from "@meadtools/brew-domain";
import {
  buildWirelessHydrometerChartData,
  hydrometerMetricSamples
} from "@meadtools/brew-domain/hydrometer";
import { L_TO_VOLUME } from "@meadtools/core/recipe";
import { radii, spacing, typography } from "@meadtools/design-tokens";

import { Button } from "@/components/button";
import { isConnectionError } from "@/api/errors";
import { BrewCharts } from "@/brews/brew-charts";
import {
  BrewTabs,
  PUBLIC_BREW_TABS,
  type PublicBrewTab
} from "@/brews/brew-detail-ui";
import { BrewCover, BrewPhotos } from "@/brews/brew-photos";
import {
  BrewTimelineSummary,
  timelineStyles
} from "@/brews/brew-timeline-summary";
import { TimeSeriesChart } from "@/charts/time-series-chart";
import { Pressable } from "@/components/pressable";
import { PublicBrewCosts } from "@/components/recipe-costs";
import { useRecipeStyles } from "@/components/recipe-view";
import {
  useContentWidth,
  useScrollContentWidth
} from "@/layout/use-content-width";
import { useThemeColors } from "@/hooks/useThemeColors";
import type { BrewEntryOutboxRecord } from "@/outbox/entry-outbox-record";
import { useApiClient } from "@/providers/app-providers";
import {
  publicBrewAsBrewResponse,
  publicBrewName,
  publicBrewRecipeSummary,
  wirelessTemperatureUnit
} from "@/recipes/public-brews";
import { numberFormat } from "@/number-format";

const NO_RECORDS: readonly BrewEntryOutboxRecord[] = [];
const WIRELESS_METRICS = ["gravity", "temperature", "battery", "abv"] as const;

/**
 * A brew another brewer shared from a public recipe, read-only, like the
 * web's public brew page: who brewed it and from which recipe, its cover,
 * timeline, charts, photos and summaries. Nothing here changes the brew.
 */
export default function PublicBrewScreen() {
  const contentWidth = useScrollContentWidth("readable", spacing.lg);
  const widthStyle = useContentWidth();
  const params = useLocalSearchParams<{ id: string; brewId: string }>();
  const recipeId = /^[1-9]\d*$/.test(params.id ?? "")
    ? Number(params.id)
    : null;
  const brewId = params.brewId ?? "";
  const { t } = useTranslation();
  const { colors, styles } = useRecipeStyles();
  const api = useApiClient();
  const query = useQuery({
    queryKey: ["public-brew", recipeId, brewId],
    queryFn: () => api.getPublicRecipeBrew(recipeId!, brewId),
    enabled: Boolean(recipeId && brewId),
    // A private or removed brew stays unavailable; say so at once.
    retry: (count, error) =>
      !(error instanceof MeadToolsApiError && error.status === 404) && count < 1
  });
  const [tab, setTab] = useState<PublicBrewTab>("timeline");
  const brew = query.data ?? null;
  const timeline = useMemo(
    () => (brew ? projectBrewTimeline(brew) : []),
    [brew]
  );

  if (!brew) {
    const missing =
      !recipeId ||
      !brewId ||
      (query.error instanceof MeadToolsApiError && query.error.status === 404);
    const offline = isConnectionError(query.error);
    return (
      <View style={styles.screen}>
        <View style={[styles.content, widthStyle]}>
          <View style={styles.card}>
            {query.isPending && !missing ? (
              <>
                <ActivityIndicator color={colors.accent} />
                <Text style={styles.muted}>
                  {t("mobileBrews.detailLoading")}
                </Text>
              </>
            ) : (
              <>
                <Text accessibilityRole="alert" style={styles.heading}>
                  {t(
                    missing
                      ? "publicBrews.unavailableTitle"
                      : offline
                        ? "mobileBrews.offlineTitle"
                        : "mobileBrews.detailError"
                  )}
                </Text>
                <Text style={styles.body}>
                  {t(
                    missing
                      ? "publicBrews.unavailableDescription"
                      : offline
                        ? "mobileBrews.offlineBody"
                        : "mobileBrews.errorBody"
                  )}
                </Text>
                {missing ? null : (
                  <Button
                    label={t("mobileBrews.retry")}
                    onPress={() => void query.refetch()}
                  />
                )}
              </>
            )}
          </View>
        </View>
      </View>
    );
  }

  const tabContent =
    tab === "charts" ? (
      <View style={screenStyles.tab}>
        <BrewCharts
          brew={publicBrewAsBrewResponse(brew)}
          records={NO_RECORDS}
        />
        <WirelessReadings logs={brew.logs} />
      </View>
    ) : tab === "photos" ? (
      <View style={screenStyles.tab}>
        <BrewPhotos brewId={brew.id} publicView />
      </View>
    ) : tab === "details" ? (
      <View style={screenStyles.tab}>
        <PublicBrewDetails brew={brew} />
      </View>
    ) : null;

  return (
    <FlatList
      data={tab === "timeline" ? timeline : []}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => (
        <TimelineRow item={item} gravityUnit={brew.gravity_unit_preference} />
      )}
      ItemSeparatorComponent={TimelineSeparator}
      onLayout={contentWidth.onLayout}
      contentContainerStyle={[screenStyles.content, contentWidth.style]}
      contentInsetAdjustmentBehavior="automatic"
      style={styles.screen}
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching}
      ListHeaderComponent={
        <View style={screenStyles.header}>
          <PublicBrewHeader brew={brew} recipeId={recipeId!} />
          <BrewCover brewId={brew.id} publicView />
          <BrewTabs tabs={PUBLIC_BREW_TABS} value={tab} onChange={setTab} />
        </View>
      }
      ListEmptyComponent={
        tab === "timeline" ? (
          <View style={styles.card}>
            <Text style={styles.muted}>
              {t("mobileBrews.timeline.emptyPublic")}
            </Text>
          </View>
        ) : null
      }
      ListFooterComponent={tabContent}
    />
  );
}

function PublicBrewHeader({
  brew,
  recipeId
}: {
  brew: PublicBrewDetailResponse;
  recipeId: number;
}) {
  const { t, i18n } = useTranslation();
  const { colors, styles } = useRecipeStyles();
  const name = publicBrewName(brew, t("mobileBrews.untitled"));
  const started = new Date(brew.start_date);
  const meta = [
    Number.isNaN(started.getTime())
      ? null
      : t("mobileBrews.started", {
          date: new Intl.DateTimeFormat(i18n.language, {
            dateStyle: "medium"
          }).format(started)
        }),
    brew.batch_number !== null
      ? t("mobileBrews.batch", { number: brew.batch_number })
      : null
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <View style={{ gap: spacing.sm }}>
      <Text accessibilityRole="header" style={styles.title}>
        {name}
      </Text>
      <View style={screenStyles.pills}>
        <Text
          style={[
            screenStyles.pill,
            { backgroundColor: colors.accent, color: colors.background }
          ]}
        >
          {t(`brewStage.${brew.stage}`)}
        </Text>
        <Text
          style={[
            screenStyles.pill,
            {
              borderColor: colors.border,
              borderWidth: 1,
              color: colors.textMuted
            }
          ]}
        >
          {t("admin.readOnly")}
        </Text>
      </View>
      {brew.owner ? (
        <Text style={styles.caption}>
          {t("byUser", { public_username: brew.owner.displayName })}
        </Text>
      ) : null}
      {meta ? <Text style={styles.caption}>{meta}</Text> : null}
      {brew.recipe_id ? (
        <Pressable
          accessibilityRole="link"
          // Back to the recipe page this was opened from, or open it.
          onPress={() =>
            router.dismissTo({
              pathname: "/recipes/[id]",
              params: { id: String(recipeId) }
            })
          }
          style={({ pressed }) => [
            screenStyles.recipeLink,
            pressed && styles.pressed
          ]}
        >
          <Text style={styles.body}>
            {`${t("brews.recipe")}: `}
            <Text
              style={{ color: colors.accent, textDecorationLine: "underline" }}
            >
              {brew.recipe_name?.trim() || t("untitledRecipe")}
            </Text>
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** The web's Batch and Recipe summaries, then any costs the brewer shares. */
function PublicBrewDetails({ brew }: { brew: PublicBrewDetailResponse }) {
  const { t, i18n } = useTranslation();
  const { styles } = useRecipeStyles();
  const summary = useMemo(() => publicBrewRecipeSummary(brew), [brew]);
  const dateTime = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
    timeStyle: "short"
  });
  const date = (value: string | null) => {
    const parsed = value ? new Date(value) : null;
    return parsed && !Number.isNaN(parsed.getTime())
      ? dateTime.format(parsed)
      : "-";
  };
  // SG to three places, as on the web's public page.
  const gravity = (value: number | null) =>
    value === null
      ? "-"
      : numberFormat(i18n.language, {
          minimumFractionDigits: 3,
          maximumFractionDigits: 3
        }).format(value);
  const volume = (liters: number | null) => {
    if (liters === null) return "-";
    const factor = L_TO_VOLUME[summary.volumeUnit];
    const amount = numberFormat(i18n.language, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    return factor
      ? `${amount.format(liters * factor)} ${summary.volumeUnit}`
      : `${amount.format(liters)} L`;
  };
  const batch: [string, string][] = [
    [
      t("batchNumber"),
      brew.batch_number === null ? "-" : `#${brew.batch_number}`
    ],
    [t("start"), date(brew.start_date)],
    [
      t("end"),
      brew.end_date
        ? date(brew.end_date)
        : capitalize(t("ongoing"), i18n.language)
    ],
    [t("brews.volume.currentVolume"), volume(brew.current_volume_liters)],
    [t("iSpindelDashboard.brews.latestGrav"), gravity(brew.latest_gravity)],
    [t("brews.entries"), numberFormat(i18n.language).format(brew.entry_count)]
  ];
  const recipe: [string, string][] = [
    [t("mobileRecipes.estimatedOg"), gravity(summary.estimatedOg)],
    [t("brews.primary.estimatedFg"), gravity(summary.estimatedFg)],
    [t("brews.primary.og"), gravity(summary.og)],
    [t("brews.primary.fg"), gravity(summary.fg)],
    [
      t("ABV"),
      summary.abv === null
        ? "-"
        : `${numberFormat(i18n.language, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(summary.abv)}%`
    ],
    [t("volume"), volume(summary.volumeLiters)]
  ];

  return (
    <>
      {(
        [
          ["batchNumber", batch],
          ["recipe", recipe]
        ] as const
      ).map(([title, rows]) => (
        <View key={title} style={styles.card}>
          <Text accessibilityRole="header" style={styles.heading}>
            {t(title)}
          </Text>
          {rows.map(([label, value]) => (
            <View accessible key={label} style={screenStyles.row}>
              <Text style={[styles.muted, screenStyles.label]}>{label}</Text>
              <Text style={[styles.body, screenStyles.value]}>{value}</Text>
            </View>
          ))}
        </View>
      ))}
      <PublicBrewCosts brewId={brew.id} />
    </>
  );
}

function capitalize(text: string, language: string) {
  return text.charAt(0).toLocaleUpperCase(language) + text.slice(1);
}

/** The web's wireless hydrometer chart, from the readings shared with the brew. */
function WirelessReadings({
  logs
}: {
  logs: PublicBrewDetailResponse["logs"];
}) {
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const { styles } = useRecipeStyles();
  const tempUnit = wirelessTemperatureUnit(logs);
  const series = useMemo(() => {
    const points = buildWirelessHydrometerChartData(logs, tempUnit);
    const palette = [
      colors.success,
      colors.error,
      colors.accent,
      colors.warning
    ];
    return WIRELESS_METRICS.map((metric, index) => ({
      key: metric,
      label: t(`mobileHydrometers.metrics.${metric}`),
      samples: hydrometerMetricSamples(points, metric),
      unit:
        metric === "gravity"
          ? "SG"
          : metric === "temperature"
            ? `°${tempUnit}`
            : metric === "abv"
              ? "%"
              : "",
      color: palette[index],
      digits: metric === "gravity" ? 4 : 2,
      minDigits: metric === "gravity" ? 3 : 0,
      initiallyVisible: metric === "gravity" || metric === "temperature",
      note: metric === "abv" ? t("mobileHydrometers.abvHint") : undefined
    })).filter((item) => item.samples.length > 0);
  }, [logs, tempUnit, colors, t]);

  return (
    <View style={[styles.card, screenStyles.chartCard]}>
      <Text accessibilityRole="header" style={styles.heading}>
        {t("brews.charts.wirelessTitle")}
      </Text>
      {series.length ? (
        <TimeSeriesChart series={series} />
      ) : (
        <Text style={styles.muted}>{t("brews.charts.noWirelessReadings")}</Text>
      )}
    </View>
  );
}

function TimelineRow({
  item,
  gravityUnit
}: {
  item: BrewTimelineItem;
  gravityUnit: "SG" | "BRIX";
}) {
  const { colors } = useThemeColors();
  return (
    <View style={timelineStyles(colors).row}>
      <BrewTimelineSummary item={item} gravityUnit={gravityUnit} />
    </View>
  );
}

// A stable component type, so separators are not remounted on every render.
function TimelineSeparator() {
  return <View style={screenStyles.separator} />;
}

const screenStyles = StyleSheet.create({
  content: { padding: spacing.lg },
  header: { gap: spacing.md, marginBottom: spacing.md },
  tab: { gap: spacing.md, marginTop: spacing.md },
  separator: { height: spacing.sm },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  pill: {
    borderRadius: radii.round,
    fontSize: typography.size.caption,
    overflow: "hidden",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs
  },
  recipeLink: { minHeight: 44, justifyContent: "center" },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    justifyContent: "space-between",
    paddingVertical: spacing.xs
  },
  label: { flexShrink: 1 },
  value: { fontWeight: typography.weight.bold, textAlign: "right" },
  // Less padding than other cards: the plot needs the width.
  chartCard: { padding: spacing.md }
});
