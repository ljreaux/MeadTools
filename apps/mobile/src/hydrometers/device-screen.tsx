import { useQuery } from "@tanstack/react-query";
import { Stack, useRouter } from "expo-router";
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  View
} from "react-native";
import { useTranslation } from "react-i18next";

import { MeadToolsApiError } from "@meadtools/api-client";
import type { HydrometerDeviceResponse } from "@meadtools/api-contract";
import {
  colorThemes,
  radii,
  spacing,
  typography
} from "@meadtools/design-tokens";

import { Button } from "@/components/button";
import { isConnectionError } from "@/api/errors";
import { Pressable } from "@/components/pressable";
import { useThemeColors } from "@/hooks/useThemeColors";
import {
  StockCard,
  StockLinkGroup,
  StockLinkRow,
  StockText
} from "@/inventory/stock-ui";
import { HydrometerDeviceManagement } from "./device-management";
import { HydrometerDeviceActions } from "./device-actions";
import { useApiClient, useSession } from "@/providers/app-providers";
import { useScrollContentWidth } from "@/layout/use-content-width";

export function HydrometerDeviceScreen({ deviceId }: { deviceId?: string }) {
  const contentWidth = useScrollContentWidth("readable", spacing.xl);
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useThemeColors();
  const styles = createStyles(colors);
  const apiClient = useApiClient();
  const { session, signOut } = useSession();
  const query = useQuery({
    queryKey: ["hydrometerDevices", session?.id],
    queryFn: () => apiClient.listHydrometerDevices(),
    enabled: Boolean(session),
    retry: (count, error) =>
      !(error instanceof MeadToolsApiError && error.status === 401) && count < 2
  });
  const sessionExpired =
    query.error instanceof MeadToolsApiError && query.error.status === 401;
  // Hide previous results on a failed refresh, especially after access is revoked.
  const devices = query.isError ? [] : (query.data ?? []);
  const device = devices.find((item) => item.id === deviceId);
  const deviceName = (item: HydrometerDeviceResponse) =>
    item.device_name?.trim() || t("mobileHydrometers.unnamedDevice");
  const brewName = (item: HydrometerDeviceResponse) =>
    item.brew_id
      ? item.brews?.name?.trim() || t("mobileHydrometers.unnamedBrew")
      : t("mobileHydrometers.noBrew");

  function status() {
    if (query.isPending)
      return (
        <View style={styles.status}>
          <ActivityIndicator color={colors.accent} />
          <Text style={styles.body}>{t("mobileHydrometers.loading")}</Text>
        </View>
      );
    const failed = query.isError;
    const missing = deviceId !== undefined;
    return (
      <View style={styles.status}>
        <Text accessibilityRole="header" style={styles.title}>
          {t(
            sessionExpired
              ? "mobileBrews.sessionExpiredTitle"
              : failed
                ? "mobileHydrometers.errorTitle"
                : missing
                  ? "mobileHydrometers.missingTitle"
                  : "mobileHydrometers.emptyTitle"
          )}
        </Text>
        <Text accessibilityLiveRegion="polite" style={styles.body}>
          {t(
            sessionExpired
              ? "mobileHydrometers.sessionExpiredBody"
              : isConnectionError(query.error)
                ? "mobileHydrometers.offlineBody"
                : failed
                  ? "mobileHydrometers.errorBody"
                  : missing
                    ? "mobileHydrometers.missingBody"
                    : "mobileHydrometers.emptyBody"
          )}
        </Text>
        <Button
          label={t(
            sessionExpired
              ? "mobileBrews.signInAgain"
              : "mobileHydrometers.refresh"
          )}
          onPress={() =>
            void (sessionExpired ? signOut({ expired: true }) : query.refetch())
          }
        />
        {missing && !sessionExpired ? (
          <Button
            label={t("mobileHydrometers.backToDevices")}
            onPress={() => router.dismissTo("/tools/hydrometers")}
          />
        ) : null}
      </View>
    );
  }

  function detail(item: HydrometerDeviceResponse) {
    return (
      <View style={styles.detail}>
        <Stack.Screen options={{ title: deviceName(item) }} />
        <StockCard>
          <StockText kind="muted">
            {t("mobileHydrometers.attachedBrew")}
          </StockText>
          <StockText kind="heading">{brewName(item)}</StockText>
          <Text selectable style={styles.caption}>
            {t("mobileHydrometers.deviceId")}: {item.id}
          </Text>
        </StockCard>
        <Button
          primary
          label={t("mobileHydrometers.readings")}
          onPress={() =>
            router.push({
              pathname: "/tools/hydrometers/readings",
              params: { deviceId: item.id }
            })
          }
        />
        {item.brew_id ? (
          <Button
            label={t("mobileHydrometers.openBrew")}
            onPress={() =>
              router.push({
                pathname: "/brews/[id]",
                params: { id: item.brew_id! }
              })
            }
          />
        ) : null}
        <HydrometerDeviceActions key={item.id} device={item} />
        <HydrometerDeviceManagement key={`manage-${item.id}`} device={item} />
      </View>
    );
  }

  const links = (
    <StockLinkGroup>
      <StockLinkRow
        first
        label={t("mobileHydrometers.setup.title")}
        onPress={() => router.push("/tools/hydrometers/setup")}
      />
      <StockLinkRow
        label={t("mobileHydrometers.lifecycle.brews")}
        onPress={() => router.push("/tools/hydrometers/brews")}
      />
    </StockLinkGroup>
  );

  return (
    <FlatList
      onLayout={contentWidth.onLayout}
      contentContainerStyle={[styles.content, contentWidth.style]}
      contentInsetAdjustmentBehavior="automatic"
      data={deviceId === undefined ? devices : device ? [device] : []}
      keyExtractor={(item) => item.id}
      ListHeaderComponent={
        deviceId === undefined && devices.length ? (
          <StockText kind="heading">
            {t("mobileHydrometers.yourDevices")}
          </StockText>
        ) : null
      }
      ListFooterComponent={deviceId === undefined ? links : null}
      ListEmptyComponent={status()}
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching}
      renderItem={({ item }) =>
        deviceId !== undefined ? (
          detail(item)
        ) : (
          // A style function on a Pressable inside <Link asChild> is dropped, so
          // navigate directly to keep the card style and press feedback.
          <Pressable
            accessibilityRole="link"
            onPress={() =>
              router.push({
                pathname: "/tools/hydrometers/[deviceId]",
                params: { deviceId: item.id }
              })
            }
            style={({ pressed }) => [styles.card, pressed && styles.pressed]}
          >
            <View style={styles.cardText}>
              <Text style={styles.title}>{deviceName(item)}</Text>
              <Text style={styles.body}>{brewName(item)}</Text>
            </View>
            <Text importantForAccessibility="no" style={styles.arrow}>
              ›
            </Text>
          </Pressable>
        )
      }
      style={styles.screen}
    />
  );
}

function createStyles(colors: typeof colorThemes.light) {
  return StyleSheet.create({
    screen: { backgroundColor: colors.background },
    content: { flexGrow: 1, gap: spacing.lg, padding: spacing.xl },
    detail: { gap: spacing.lg },
    card: {
      alignItems: "center",
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.lg,
      borderWidth: 1,
      flexDirection: "row",
      gap: spacing.md,
      padding: spacing.lg
    },
    cardText: { flex: 1, gap: spacing.xs },
    arrow: { color: colors.textMuted, fontSize: typography.size.title - 4 },
    title: {
      color: colors.text,
      fontSize: typography.size.action,
      fontWeight: typography.weight.bold
    },
    body: { color: colors.textMuted, fontSize: typography.size.body },
    caption: { color: colors.textMuted, fontSize: typography.size.caption },
    status: {
      alignItems: "center",
      gap: spacing.lg,
      paddingVertical: spacing.xl
    },
    pressed: { opacity: 0.7 }
  });
}
