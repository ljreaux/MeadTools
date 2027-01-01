import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ActivityIndicator,
  Alert,
  AppState,
  FlatList,
  StyleSheet,
  Text,
  View
} from "react-native";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import type { HydrometerLogResponse } from "@meadtools/api-contract";
import { MeadToolsApiError } from "@meadtools/api-client";
import {
  buildWirelessHydrometerChartData,
  convertReadingTemperature,
  hydrometerMetricSamples,
  readingGravity
} from "@meadtools/brew-domain/hydrometer";
import { toBrix } from "@meadtools/core/gravity";
import { radii, spacing, typography } from "@meadtools/design-tokens";

import { Button } from "@/components/button";
import { isConnectionError } from "@/api/errors";
import { CalculatorField, Chips, Segmented } from "@/components/calculator-ui";
import { DateTimeField } from "@/components/date-time-field";
import { TimeSeriesChart } from "@/charts/time-series-chart";
import { useThemeColors } from "@/hooks/useThemeColors";
import { StockCard } from "@/inventory/stock-ui";
import { LineMenuButton } from "@/recipes/line-menu";
import { useApiClient, useSession } from "@/providers/app-providers";
import {
  useContentWidth,
  useScrollContentWidth
} from "@/layout/use-content-width";
import { HydrometerLogEditor } from "./log-editor";
import { numberFormat } from "@/number-format";

const presets = ["day", "week", "month", "all", "custom"] as const;
type RangePreset = (typeof presets)[number];
const DAY = 86400000;
const presetDays = { day: 1, week: 7, month: 30 } as const;

const metrics = ["gravity", "temperature", "battery", "abv"] as const;

export function HydrometerReadingsScreen({
  deviceId,
  brewId
}: {
  deviceId?: string;
  brewId?: string;
}) {
  const widthStyle = useContentWidth();
  const contentWidth = useScrollContentWidth("readable", spacing.xl);
  const { t, i18n } = useTranslation();
  const { colors } = useThemeColors();
  const api = useApiClient();
  const cache = useQueryClient();
  const { session, signOut } = useSession();
  const [foreground, setForeground] = useState(
    AppState.currentState === "active"
  );
  useEffect(() => {
    const listener = AppState.addEventListener("change", (state) =>
      setForeground(state === "active")
    );
    return () => listener.remove();
  }, []);
  const [range, setRange] = useState(() => ({
    start: new Date(Date.now() - 86400000),
    end: new Date()
  }));
  const [appliedRange, setAppliedRange] = useState(range);
  const [liveRange, setLiveRange] = useState(true);
  const [preset, setPreset] = useState<RangePreset>("day");
  const [gravityUnit, setGravityUnit] = useState<"SG" | "Brix">("SG");
  const [tempUnit, setTempUnit] = useState<"C" | "F">("C");
  const [editing, setEditing] = useState<HydrometerLogResponse | null>(null);
  const [mutationError, setMutationError] = useState(false);
  const validRange = range.start <= range.end;
  const query = useQuery({
    queryKey: [
      "hydrometerLogs",
      session?.id,
      deviceId ?? null,
      brewId ?? null,
      appliedRange.start.toISOString(),
      liveRange ? "live" : appliedRange.end.toISOString()
    ],
    queryFn: async () => {
      if (brewId) return api.listBrewHydrometerLogs(brewId);
      const owned = await api.listHydrometerDevices();
      if (!owned.some((device) => device.id === deviceId))
        throw new MeadToolsApiError(404, { error: "Device unavailable" });
      return api.listHydrometerLogs({
        deviceId: deviceId!,
        startDate: appliedRange.start.toISOString(),
        endDate: (liveRange ? new Date() : appliedRange.end).toISOString()
      });
    },
    enabled: Boolean(session && (deviceId || brewId)),
    refetchInterval: foreground ? 30_000 : false,
    retry: (count, error) =>
      !(error instanceof MeadToolsApiError && error.status === 401) && count < 1
  });
  const logs = useMemo(
    () =>
      query.isError
        ? []
        : [...(query.data ?? [])].sort(
            (a, b) => Date.parse(b.datetime) - Date.parse(a.datetime)
          ),
    [query.data, query.isError]
  );
  // A brew's readings can be empty because nothing sends any.
  const devices = useQuery({
    queryKey: ["hydrometerDevices", session?.id],
    queryFn: () => api.listHydrometerDevices(),
    enabled: Boolean(session && brewId) && query.isSuccess && logs.length === 0
  });
  const unlinked =
    Boolean(brewId) &&
    query.isSuccess &&
    logs.length === 0 &&
    devices.isSuccess &&
    !devices.data.some((device) => device.brew_id === brewId);
  const points = useMemo(
    () => buildWirelessHydrometerChartData(logs, tempUnit),
    [logs, tempUnit]
  );
  const chartSeries = useMemo(
    () =>
      metrics.map((metric, index) => ({
        key: metric,
        label: t(`mobileHydrometers.metrics.${metric}`),
        samples: hydrometerMetricSamples(points, metric, gravityUnit),
        unit:
          metric === "gravity"
            ? gravityUnit
            : metric === "temperature"
              ? `°${tempUnit}`
              : metric === "abv"
                ? "%"
                : "",
        color: [colors.success, colors.error, colors.accent, colors.warning][
          index
        ],
        digits: metric === "gravity" ? (gravityUnit === "Brix" ? 1 : 4) : 2,
        minDigits: metric === "gravity" && gravityUnit === "SG" ? 3 : 0,
        initiallyVisible: metric === "gravity" || metric === "temperature",
        note: metric === "abv" ? t("mobileHydrometers.abvHint") : undefined
      })),
    [points, gravityUnit, tempUnit, colors, t]
  );
  const date = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "short",
    timeStyle: "short"
  });
  const number = numberFormat(i18n.language, { maximumFractionDigits: 2 });
  const gravityNumber = numberFormat(i18n.language, {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3
  });
  /** The list follows the units chosen for the chart. */
  const gravityText = (log: HydrometerLogResponse) =>
    gravityUnit === "Brix"
      ? `${oneDecimal.format(toBrix(readingGravity(log)))} °Bx`
      : `${gravityNumber.format(readingGravity(log))} SG`;
  const temperatureText = (log: HydrometerLogResponse) =>
    `${oneDecimal.format(convertReadingTemperature(log.temperature, log.temp_units ?? "F", tempUnit))} °${tempUnit}`;
  const oneDecimal = numberFormat(i18n.language, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1
  });
  const expired =
    query.error instanceof MeadToolsApiError && query.error.status === 401;
  const mutation = useMutation({
    mutationFn: (action: () => Promise<unknown>) => action(),
    onSuccess: async () => {
      setEditing(null);
      setMutationError(false);
      await cache.invalidateQueries({
        queryKey: ["hydrometerLogs", session?.id]
      });
    },
    onError: () => setMutationError(true)
  });
  /** Live presets load at once; custom dates wait for Apply, and can then be deleted. */
  function choosePreset(next: RangePreset) {
    setPreset(next);
    const end = new Date();
    if (next === "custom") {
      const start =
        appliedRange.start.getTime() > 0
          ? appliedRange.start
          : new Date(end.getTime() - presetDays.month * DAY);
      setRange({ start, end });
      return;
    }
    setAppliedRange({
      start:
        next === "all"
          ? new Date(0)
          : new Date(end.getTime() - presetDays[next] * DAY),
      end
    });
    setLiveRange(true);
  }
  function confirmDelete(log?: HydrometerLogResponse) {
    Alert.alert(
      t("mobileHydrometers.deleteLogs"),
      t(
        log
          ? "mobileHydrometers.deleteLogConfirm"
          : "mobileHydrometers.deleteRangeConfirm",
        {
          from: date.format(appliedRange.start),
          to: date.format(appliedRange.end)
        }
      ),
      [
        { text: t("cancel"), style: "cancel" },
        {
          text: t("desktop.delete"),
          style: "destructive",
          onPress: () =>
            mutation.mutate(() =>
              log
                ? api.deleteHydrometerLog(log.id, log.device_id!)
                : api.deleteHydrometerLogsInRange({
                    deviceId: deviceId!,
                    startDate: appliedRange.start.toISOString(),
                    endDate: appliedRange.end.toISOString()
                  })
            )
        }
      ]
    );
  }
  /** Closes this sheet first, or the brew's hydrometer page would open behind it. */
  function linkHydrometer() {
    router.back();
    router.push({
      pathname: "/tools/hydrometers/brews/[brewId]",
      params: { brewId: brewId! }
    });
  }
  if (!deviceId && !brewId) {
    return (
      <View
        style={[
          styles.content,
          widthStyle,
          { backgroundColor: colors.background }
        ]}
      >
        <Text style={{ color: colors.text }}>
          {t("mobileHydrometers.missingTitle")}
        </Text>
      </View>
    );
  }

  const header = (
    <View style={styles.header}>
      {!brewId ? (
        <>
          <Chips
            compact
            label={t("mobileHydrometers.ranges.label")}
            options={presets}
            value={preset}
            onChange={choosePreset}
            optionLabel={(value) => t(`mobileHydrometers.ranges.${value}`)}
          />
          {preset === "custom" ? (
            <StockCard>
              <CalculatorField label={t("mobileHydrometers.from")}>
                <DateTimeField
                  label={t("mobileHydrometers.from")}
                  value={range.start}
                  onChange={(start) =>
                    setRange((prior) => ({ ...prior, start }))
                  }
                />
              </CalculatorField>
              <CalculatorField
                label={t("mobileHydrometers.to")}
                warning={
                  validRange ? null : t("mobileHydrometers.invalidRange")
                }
              >
                <DateTimeField
                  label={t("mobileHydrometers.to")}
                  value={range.end}
                  onChange={(end) => setRange((prior) => ({ ...prior, end }))}
                />
              </CalculatorField>
              <Button
                label={t("mobileHydrometers.applyRange")}
                disabled={!validRange}
                onPress={() => {
                  setAppliedRange({ ...range });
                  setLiveRange(false);
                }}
              />
            </StockCard>
          ) : null}
        </>
      ) : null}
      {query.isPending ? (
        <ActivityIndicator color={colors.accent} />
      ) : query.isError ? (
        <>
          <Text
            accessibilityLiveRegion="polite"
            style={{ color: colors.error }}
          >
            {t(
              expired
                ? "mobileHydrometers.sessionExpiredBody"
                : isConnectionError(query.error)
                  ? "mobileHydrometers.offlineBody"
                  : "mobileHydrometers.errorBody"
            )}
          </Text>
          <Button
            label={t(
              expired ? "mobileBrews.signInAgain" : "mobileHydrometers.refresh"
            )}
            onPress={() =>
              void (expired ? signOut({ expired: true }) : query.refetch())
            }
          />
        </>
      ) : unlinked ? (
        <>
          <Text style={{ color: colors.text }}>
            {t("mobileHydrometers.lifecycle.noLinkedDevices")}
          </Text>
          <Button
            label={t("mobileHydrometers.lifecycle.linkDevice")}
            onPress={linkHydrometer}
            primary
          />
        </>
      ) : (
        <>
          <TimeSeriesChart series={chartSeries} />
          <View style={styles.actions}>
            <View style={styles.unit}>
              <Segmented
                compact
                label={t("mobileHydrometers.gravityUnit")}
                options={["SG", "Brix"]}
                value={gravityUnit}
                onChange={setGravityUnit}
                optionLabel={(value) => value}
              />
            </View>
            <View style={styles.unit}>
              <Segmented
                compact
                label={t("temperature")}
                options={["C", "F"]}
                value={tempUnit}
                onChange={setTempUnit}
                optionLabel={(value) => `°${value}`}
              />
            </View>
          </View>
          <Text style={[styles.caption, { color: colors.textMuted }]}>
            {brewId || liveRange
              ? [
                  t("mobileHydrometers.liveRefresh"),
                  brewId ? null : t("mobileHydrometers.customHint")
                ]
                  .filter(Boolean)
                  .join(" ")
              : t("mobileHydrometers.fixedRange")}
          </Text>
          <Text
            accessibilityRole="header"
            style={[styles.title, { color: colors.text }]}
          >
            {t("mobileHydrometers.logsCount", { count: logs.length })}
          </Text>
          {deviceId && !liveRange && logs.length ? (
            <Button
              destructive
              label={t("mobileHydrometers.deleteRange")}
              disabled={mutation.isPending}
              onPress={() => confirmDelete()}
            />
          ) : null}
        </>
      )}
      {mutationError && !editing ? (
        <Text accessibilityLiveRegion="polite" style={{ color: colors.error }}>
          {t("mobileHydrometers.saveError")}
        </Text>
      ) : null}
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <FlatList
        onLayout={contentWidth.onLayout}
        contentContainerStyle={[styles.content, contentWidth.style]}
        contentInsetAdjustmentBehavior="automatic"
        data={logs}
        keyExtractor={(log) => log.id}
        onRefresh={() => void query.refetch()}
        refreshing={query.isRefetching}
        ListHeaderComponent={header}
        renderItem={({ item: log, index }) => (
          <View
            style={[
              styles.row,
              { borderColor: colors.border, backgroundColor: colors.surface },
              index === 0 && styles.rowFirst,
              index === logs.length - 1 && styles.rowLast
            ]}
          >
            <View style={styles.cardText}>
              <Text style={[styles.reading, { color: colors.text }]}>
                {gravityText(log)} · {temperatureText(log)}
              </Text>
              <Text style={[styles.caption, { color: colors.textMuted }]}>
                {date.format(new Date(log.datetime))}
              </Text>
              <Text style={[styles.caption, { color: colors.textMuted }]}>
                {t("mobileHydrometers.fields.battery")}:{" "}
                {number.format(log.battery)} ·{" "}
                {t("mobileHydrometers.fields.angle")}:{" "}
                {number.format(log.angle)}°
              </Text>
            </View>
            {log.device_id ? (
              <LineMenuButton
                name={date.format(new Date(log.datetime))}
                disabled={mutation.isPending}
                actions={[
                  {
                    label: t("edit"),
                    onPress: () => {
                      setMutationError(false);
                      setEditing(log);
                    }
                  },
                  {
                    label: t("desktop.delete"),
                    destructive: true,
                    onPress: () => confirmDelete(log)
                  }
                ]}
              />
            ) : null}
          </View>
        )}
      />
      {editing ? (
        <HydrometerLogEditor
          key={editing.id}
          log={editing}
          onClose={() => setEditing(null)}
          busy={mutation.isPending}
          error={mutationError}
          onSave={(input) =>
            mutation.mutate(() =>
              api.updateHydrometerLog(editing.id, editing.device_id!, input)
            )
          }
        />
      ) : null}
    </View>
  );
}
const styles = StyleSheet.create({
  content: { padding: spacing.xl },
  header: { gap: spacing.md, paddingBottom: spacing.md },
  title: {
    fontSize: typography.size.action,
    fontWeight: typography.weight.bold
  },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  unit: { flex: 1, minWidth: 120 },
  caption: { fontSize: typography.size.caption },
  reading: {
    fontSize: typography.size.body,
    fontVariant: ["tabular-nums"],
    fontWeight: typography.weight.bold
  },
  cardText: { flex: 1, gap: 2 },
  // Rows share one card: each draws its sides and the line under it.
  row: {
    alignItems: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    flexDirection: "row",
    gap: spacing.sm,
    paddingLeft: spacing.lg,
    paddingRight: spacing.sm,
    paddingVertical: spacing.sm
  },
  rowFirst: {
    borderTopLeftRadius: radii.lg,
    borderTopRightRadius: radii.lg,
    borderTopWidth: 1
  },
  rowLast: {
    borderBottomLeftRadius: radii.lg,
    borderBottomRightRadius: radii.lg,
    borderBottomWidth: 1
  }
});
