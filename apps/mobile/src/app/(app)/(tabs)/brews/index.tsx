import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View
} from "react-native";
import { useTranslation } from "react-i18next";

import { MeadToolsApiError } from "@meadtools/api-client";
import {
  projectBrewViewListItem,
  type BrewStage,
  type BrewViewListItem
} from "@meadtools/brew-domain";
import {
  brewListRecipeOptions,
  queryBrewList,
  type BrewListRecipeFilter,
  type BrewListSort,
  type BrewListStageFilter,
  type BrewListStatus
} from "@meadtools/brew-domain/brew-list";
import { colorThemes, radii, spacing, typography } from "@meadtools/design-tokens";

import { Segmented } from "@/components/calculator-ui";
import { isConnectionError as isConnectionFailure } from "@/api/errors";
import { DisclosureIcon } from "@/components/disclosure-icon";
import { Pressable } from "@/components/pressable";
import { useThemeColors } from "@/hooks/useThemeColors";
import { useApiClient, useSession } from "@/providers/app-providers";
import { SplitPlaceholder, useSplitLayout } from "@/layout/split-layout";
import { useAllBrewEntryOutboxRecords } from "@/outbox/entry-outbox-provider";
import { brewListSyncState, outboxRecordsByBrew } from "@/outbox/list-sync-state";
import { effectiveStage } from "@/outbox/stage-change";
import { useScrollContentWidth } from "@/layout/use-content-width";
import { numberFormat } from "@/number-format";
import { ChoiceMenu } from "@/recipes/line-menu";

const STATUSES = ["active", "completed", "all"] as const satisfies readonly BrewListStatus[];
const STAGES = [
  "PLANNED",
  "PRIMARY",
  "SECONDARY",
  "BULK_AGE",
  "STABILIZED",
  "BACKSWEETENED",
  "PACKAGED",
  "COMPLETE"
] as const satisfies readonly BrewStage[];
const SORTS = {
  startAsc: { key: "start_date", direction: "asc" },
  startDesc: { key: "start_date", direction: "desc" },
  endDesc: { key: "end_date", direction: "desc" },
  endAsc: { key: "end_date", direction: "asc" }
} as const satisfies Record<string, BrewListSort>;
type SortOption = keyof typeof SORTS;
const SORT_OPTIONS = Object.keys(SORTS) as SortOption[];
/** Oldest start first, the order the brew list has always used. */
const DEFAULT_SORT: SortOption = "startAsc";
const ALL = "all";
const NO_RECIPE = "none";

export default function BrewsScreen() {
  const { mode } = useSplitLayout();
  const { t } = useTranslation();
  // Beside the list, the stack's first screen is the empty detail pane.
  if (mode === "split") return <SplitPlaceholder message={t("mobileBrews.splitPlaceholder")} />;
  return <BrewList />;
}

/** The brew list, as its own screen or in the list pane beside a brew. */
export function BrewList() {
  const contentWidth = useScrollContentWidth("wide", spacing.lg);
  const { mode, open, selectedId } = useSplitLayout();
  const { colors } = useThemeColors();
  const styles = createStyles(colors);
  const { t, i18n } = useTranslation();
  const { fontScale } = useWindowDimensions();
  const stackHeading = fontScale >= LARGE_TEXT_SCALE;
  const apiClient = useApiClient();
  const { session, signOut } = useSession();
  const brewsQuery = useQuery({
    queryKey: ["brews", session?.id],
    queryFn: () => apiClient.listBrews(),
    enabled: Boolean(session),
    select: (brews) => brews.map(projectBrewViewListItem)
  });
  const isSessionError =
    brewsQuery.error instanceof MeadToolsApiError &&
    brewsQuery.error.status === 401;
  const isConnectionError = isConnectionFailure(brewsQuery.error);
  const allBrews = useMemo(
    () => (isSessionError ? [] : (brewsQuery.data ?? [])),
    [brewsQuery.data, isSessionError]
  );

  // Beside an open brew, rows also show queued entries, so a change made
  // offline in the detail pane shows up in the list too.
  const outboxRecords = useAllBrewEntryOutboxRecords();
  const recordsByBrew = useMemo(
    () => (mode === "split" ? outboxRecordsByBrew(outboxRecords) : null),
    [mode, outboxRecords]
  );

  const [status, setStatus] = useState<BrewListStatus>("active");
  const [search, setSearch] = useState("");
  const [stage, setStage] = useState<BrewListStageFilter>(ALL);
  const [recipe, setRecipe] = useState<string>(ALL);
  const [sort, setSort] = useState<SortOption>(DEFAULT_SORT);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const recipeFilter: BrewListRecipeFilter =
    recipe === ALL || recipe === NO_RECIPE ? recipe : Number(recipe);
  const recipeOptions = useMemo(() => brewListRecipeOptions(allBrews), [allBrews]);
  const recipeNames = useMemo(
    () => new Map(recipeOptions.map((option) => [String(option.id), option.name])),
    [recipeOptions]
  );
  const statusBrews = useMemo(
    () => queryBrewList(allBrews, { status }),
    [allBrews, status]
  );
  const brews = useMemo(
    () =>
      queryBrewList(allBrews, {
        status,
        stage,
        recipe: recipeFilter,
        search: search.trim(),
        sort: SORTS[sort]
      }),
    [allBrews, status, stage, recipeFilter, search, sort]
  );
  const activeFilterCount =
    (stage !== ALL ? 1 : 0) + (recipe !== ALL ? 1 : 0) + (sort !== DEFAULT_SORT ? 1 : 0);
  const isNarrowed = search.trim() !== "" || stage !== ALL || recipe !== ALL;
  const hasLoaded = !brewsQuery.isPending && !brewsQuery.isError;

  function clearFilters() {
    setSearch("");
    setStage(ALL);
    setRecipe(ALL);
    setSort(DEFAULT_SORT);
  }

  function renderStatus() {
    if (brewsQuery.isPending) {
      return (
        <View style={styles.status}>
          <ActivityIndicator color={colors.accent} />
          <Text style={styles.statusBody}>{t("mobileBrews.loading")}</Text>
        </View>
      );
    }

    if (brewsQuery.isError) {
      return (
        <View
          accessibilityRole="alert"
          style={[styles.status, brews.length > 0 && styles.statusBanner]}
        >
          <Text style={styles.statusTitle}>
            {t(
              isSessionError
                ? "mobileBrews.sessionExpiredTitle"
                : isConnectionError
                  ? "mobileBrews.offlineTitle"
                  : "mobileBrews.errorTitle"
            )}
          </Text>
          <Text style={styles.statusBody}>
            {t(
              isSessionError
                ? "mobileBrews.sessionExpiredBody"
                : isConnectionError
                  ? "mobileBrews.offlineBody"
                  : "mobileBrews.errorBody"
            )}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void (isSessionError ? signOut({ expired: true }) : brewsQuery.refetch())}
            style={styles.retryButton}
          >
            <Text style={styles.retryText}>
              {t(isSessionError ? "mobileBrews.signInAgain" : "mobileBrews.retry")}
            </Text>
          </Pressable>
        </View>
      );
    }

    if (statusBrews.length > 0 && isNarrowed) {
      return (
        <View style={styles.status}>
          <Text style={styles.statusTitle}>{t("mobileBrews.list.noMatchesTitle")}</Text>
          <Text style={styles.statusBody}>{t("mobileBrews.list.noMatchesBody")}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={clearFilters}
            style={styles.retryButton}
          >
            <Text style={styles.retryText}>{t("brews.filters.clear")}</Text>
          </Pressable>
        </View>
      );
    }

    return (
      <View style={styles.status}>
        <Text style={styles.statusTitle}>
          {t(
            status === "completed"
              ? "mobileBrews.list.emptyCompletedTitle"
              : status === "all"
                ? "mobileBrews.list.emptyAllTitle"
                : "mobileBrews.emptyTitle"
          )}
        </Text>
        <Text style={styles.statusBody}>
          {t(
            status === "completed"
              ? "mobileBrews.list.emptyCompletedBody"
              : "mobileBrews.emptyBody"
          )}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => void brewsQuery.refetch()}
          style={styles.retryButton}
        >
          <Text style={styles.retryText}>{t("mobileBrews.refresh")}</Text>
        </Pressable>
      </View>
    );
  }

  const dateFormatter = new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium" });
  function formatDate(value: string) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : dateFormatter.format(date);
  }

  function renderFilters() {
    return (
      <View style={styles.filters}>
        <View style={styles.filterMenus}>
        <ChoiceMenu<BrewListStageFilter>
          label={t("brews.stage")}
          onChange={setStage}
          optionLabel={(option) =>
            option === ALL ? t("brews.filters.allStages") : t(`brewStage.${option}`)
          }
          options={[ALL, ...STAGES]}
          value={stage}
        />
        <ChoiceMenu<string>
          label={t("brews.filters.recipe.label")}
          onChange={setRecipe}
          optionLabel={(option) =>
            option === ALL
              ? t("brews.filters.recipe.all")
              : option === NO_RECIPE
                ? t("brews.filters.recipe.none")
                : (recipeNames.get(option) ?? option)
          }
          options={[ALL, NO_RECIPE, ...recipeOptions.map((option) => String(option.id))]}
          value={recipe}
        />
        <ChoiceMenu<SortOption>
          label={t("mobileBrews.list.sort")}
          showLabel
          onChange={setSort}
          optionLabel={(option) => t(`mobileBrews.list.sorts.${option}`)}
          options={SORT_OPTIONS}
          value={sort}
        />
        </View>
        {activeFilterCount > 0 ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setStage(ALL);
              setRecipe(ALL);
              setSort(DEFAULT_SORT);
            }}
            style={styles.textButton}
          >
            <Text style={styles.textButtonLabel}>{t("brews.filters.clear")}</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  function renderListControls() {
    return (
      <View style={styles.controls}>
        <Segmented
          label={t("mobileBrews.list.show")}
          onChange={setStatus}
          optionLabel={(option) => t(`mobileBrews.list.status.${option}`)}
          options={STATUSES}
          value={status}
        />
        <TextInput
          accessibilityLabel={t("mobileBrews.list.search")}
          autoCapitalize="none"
          autoCorrect={false}
          clearButtonMode="while-editing"
          onChangeText={setSearch}
          placeholder={t("mobileBrews.list.search")}
          placeholderTextColor={colors.placeholder}
          returnKeyType="search"
          style={styles.search}
          value={search}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: filtersOpen }}
          onPress={() => setFiltersOpen((open) => !open)}
          style={[styles.textButton, styles.filterToggle]}
        >
          <Text style={styles.textButtonLabel}>
            {activeFilterCount > 0
              ? t("mobileBrews.list.filtersCount", { count: activeFilterCount })
              : t("brews.filters.label")}
          </Text>
          <DisclosureIcon open={filtersOpen} />
        </Pressable>
        {filtersOpen ? renderFilters() : null}
      </View>
    );
  }

  function renderBrew({ item: brew }: { item: BrewViewListItem }) {
    const name = brew.name?.trim() || brew.recipe_name || t("mobileBrews.untitled");
    const volume = brew.current_volume_liters;
    const records = recordsByBrew?.get(brew.id);
    const shownStage = records ? effectiveStage(brew.stage, records) : brew.stage;
    const syncState = records ? brewListSyncState(records) : null;

    return (
      // A style function on a Pressable inside <Link asChild> is dropped, so
      // navigate directly to keep the card style and press feedback.
      <Pressable
        accessibilityRole="link"
        accessibilityState={{ selected: brew.id === selectedId }}
        onPress={() => open({ pathname: "/brews/[id]", params: { id: brew.id } })}
        style={({ pressed }) => [styles.card, brew.id === selectedId && styles.cardSelected, pressed && styles.cardPressed]}
      >
        <View style={[styles.cardHeading, stackHeading && styles.cardHeadingStacked]}>
          <Text numberOfLines={2} style={styles.brewName}>
            {name}
          </Text>
          <Text style={styles.stage}>{t(`brewStage.${shownStage}`)}</Text>
        </View>
        {brew.recipe_name && brew.recipe_name !== name ? (
          <Text numberOfLines={1} style={styles.detailText}>
            {brew.recipe_name}
          </Text>
        ) : null}
        <View style={styles.metadata}>
          {brew.end_date ? (
            <Text style={styles.detailText}>
              {t("mobileBrews.list.ended", { date: formatDate(brew.end_date) })}
            </Text>
          ) : (
            <Text style={styles.detailText}>
              {t("mobileBrews.started", { date: formatDate(brew.start_date) })}
            </Text>
          )}
          {volume !== null ? (
            <Text style={styles.detailText}>
              {t("mobileBrews.volume", {
                value: numberFormat(i18n.language, {
                  maximumFractionDigits: 1
                }).format(volume)
              })}
            </Text>
          ) : null}
          <Text style={styles.detailText}>
            {t("mobileBrews.entries", { count: brew.entry_count })}
          </Text>
        </View>
        {syncState ? (
          <Text
            style={[
              styles.detailText,
              syncState.tone === "warning" && styles.syncWarning,
              syncState.tone === "error" && styles.syncError
            ]}
          >
            {t(`mobileBrews.${syncState.message}`)}
          </Text>
        ) : null}
      </Pressable>
    );
  }

  return (
    <FlatList
      onLayout={contentWidth.onLayout}
      contentContainerStyle={[styles.content, contentWidth.style, brews.length === 0 && styles.emptyContent]}
      contentInsetAdjustmentBehavior="automatic"
      data={brews}
      keyExtractor={(brew) => brew.id}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      ListEmptyComponent={renderStatus}
      ListHeaderComponent={
        <View>
          <View style={styles.header}>
            {/* The navigation bar already says "Brews"; the count stands in for a heading. */}
            <View style={styles.countBox}>
              {hasLoaded ? (
                <Text accessibilityLiveRegion="polite" style={styles.count}>
                  {t(
                    status === "completed"
                      ? "mobileBrews.list.completedCount"
                      : status === "all"
                        ? "mobileBrews.list.allCount"
                        : "mobileBrews.activeCount",
                    { count: brews.length }
                  )}
                </Text>
              ) : null}
            </View>
            {!isSessionError ? (
              <View style={styles.headerActions}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push("/scan-brew")}
                  style={({ pressed }) => [styles.scanButton, pressed && styles.cardPressed]}
                >
                  <Text style={styles.scanButtonText}>{t("mobileBrews.qr.scan")}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push("/new-brew")}
                  style={({ pressed }) => [styles.newButton, pressed && styles.cardPressed]}
                >
                  <Text style={styles.newButtonText}>{t("brews.new")}</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
          {hasLoaded || allBrews.length > 0 ? renderListControls() : null}
          {brews.length > 0 && brewsQuery.isError ? renderStatus() : null}
        </View>
      }
      onRefresh={() => void brewsQuery.refetch()}
      refreshing={brewsQuery.isRefetching}
      renderItem={renderBrew}
      style={styles.list}
    />
  );
}

/** Font scale from which side-by-side text no longer fits a phone row. */
const LARGE_TEXT_SCALE = 1.35;

function createStyles(colors: typeof colorThemes.light) {
  return StyleSheet.create({
    list: { backgroundColor: colors.background },
    content: {
      gap: spacing.md,
      padding: spacing.lg
    },
    emptyContent: { flexGrow: 1 },
    countBox: { justifyContent: "center" },
    // The count on its own line, then the two actions side by side.
    header: { gap: spacing.sm, marginBottom: spacing.md },
    newButton: {
      alignItems: "center",
      backgroundColor: colors.accent,
      borderRadius: radii.md,
      flexGrow: 1,
      justifyContent: "center",
      minHeight: 44,
      paddingHorizontal: spacing.lg,
      width: "40%"
    },
    newButtonText: { color: colors.onAccent, fontWeight: typography.weight.bold, textAlign: "center" },
    headerActions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
    scanButton: {
      alignItems: "center",
      flexGrow: 1,
      borderColor: colors.accent,
      borderRadius: radii.md,
      borderWidth: 1,
      justifyContent: "center",
      minHeight: 44,
      paddingHorizontal: spacing.lg,
      width: "40%"
    },
    scanButtonText: { color: colors.text, fontWeight: typography.weight.bold, textAlign: "center" },
    count: {
      color: colors.textMuted,
      fontSize: typography.size.body
    },
    card: {
      borderColor: colors.border,
      borderRadius: radii.lg,
      borderWidth: 1,
      backgroundColor: colors.surface,
      gap: spacing.sm,
      padding: spacing.lg
    },
    // Same outer size as a card: the thicker border takes from the padding.
    syncWarning: { color: colors.warning },
    syncError: { color: colors.error },
    cardSelected: { borderColor: colors.accent, borderWidth: 2, padding: spacing.lg - 1 },
    cardPressed: { opacity: 0.7 },
    cardHeading: {
      alignItems: "flex-start",
      flexDirection: "row",
      justifyContent: "space-between",
      gap: spacing.md
    },
    // Large text sizes leave no room beside the stage pill, so it moves below.
    cardHeadingStacked: { flexDirection: "column", gap: spacing.sm },
    brewName: {
      color: colors.text,
      flexShrink: 1,
      flexGrow: 1,
      fontSize: typography.size.action,
      fontWeight: typography.weight.bold
    },
    stage: {
      color: colors.onAccent,
      backgroundColor: colors.accent,
      borderRadius: radii.round,
      fontSize: typography.size.caption,
      overflow: "hidden",
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs
    },
    metadata: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
    // The list's own gap already separates the controls from the first brew.
    controls: { gap: spacing.md },
    search: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.lg,
      borderWidth: 1,
      color: colors.text,
      fontSize: typography.size.body,
      minHeight: 48,
      paddingHorizontal: spacing.lg
    },
    filters: { gap: spacing.sm },
    filterMenus: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
    filterToggle: { alignItems: "center", flexDirection: "row", gap: spacing.xs },
    textButton: {
      alignSelf: "flex-start",
      justifyContent: "center",
      minHeight: 44
    },
    textButtonLabel: {
      color: colors.accent,
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold
    },
    detailText: { color: colors.textMuted, fontSize: typography.size.caption },
    status: {
      alignItems: "center",
      flex: 1,
      justifyContent: "center",
      gap: spacing.md,
      paddingVertical: spacing.xxl
    },
    statusBanner: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.lg,
      borderWidth: 1,
      flex: 0,
      marginBottom: spacing.md,
      padding: spacing.lg
    },
    statusTitle: {
      color: colors.text,
      fontSize: typography.size.action,
      fontWeight: typography.weight.bold,
      textAlign: "center"
    },
    statusBody: {
      color: colors.textMuted,
      fontSize: typography.size.body,
      textAlign: "center"
    },
    retryButton: {
      borderRadius: radii.md,
      backgroundColor: colors.accent,
      paddingHorizontal: spacing.xl,
      paddingVertical: spacing.md
    },
    retryText: { color: colors.onAccent, fontWeight: typography.weight.bold }
  });
}
