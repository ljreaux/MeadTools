import { useQuery } from "@tanstack/react-query";
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from "expo-camera";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { ActivityIndicator, Linking, ScrollView, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";

import { colorThemes, radii, spacing, typography } from "@meadtools/design-tokens";

import { readScan, scanFailure, scanOrigins } from "@/brews/brew-qr-logic";
import { Pressable } from "@/components/pressable";
import { apiBaseUrl, publicWebOrigin } from "@/config/api";
import { useIsOnline } from "@/hooks/useIsOnline";
import { useThemeColors } from "@/hooks/useThemeColors";
import { openWebPageInApp } from "@/linking/web-page";
import { useApiClient, useSession } from "@/providers/app-providers";
import { openInSplitTabFromModal } from "@/layout/split-layout";
import { useSplitLayoutMode } from "@/layout/use-window-class";
import { useContentWidth, useScrollContentWidth } from "@/layout/use-content-width";

const origins = scanOrigins(publicWebOrigin, apiBaseUrl);

type Outcome =
  | { kind: "opening" }
  | { kind: "notBrew" }
  | { kind: "notOwned"; webUrl: string }
  | { kind: "failed" };

/**
 * Scans a brew QR code (from the web or Mobile) and opens the brew in the
 * app. Premium, like showing codes. A phone's own camera opens printed
 * codes in the app too, through App Links and Universal Links, for anyone.
 */
export default function ScanBrewScreen() {
  const widthStyle = useContentWidth();
  const contentWidth = useScrollContentWidth("readable", spacing.lg);
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const styles = createStyles(colors);
  const router = useRouter();
  const api = useApiClient();
  const { session } = useSession();
  const online = useIsOnline();
  const splitMode = useSplitLayoutMode();
  const [permission, requestPermission] = useCameraPermissions();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  // The camera reports the same code many times a second; handle each once.
  const lastScan = useRef<string | null>(null);
  const premium = useQuery({
    queryKey: ["account-premium", session?.id],
    queryFn: () => api.getPremiumStatus(),
    enabled: Boolean(session),
    refetchOnMount: "always"
  });

  function openBrew(id: string) {
    if (splitMode === "split") {
      openInSplitTabFromModal("/brews", `/brews/${id}`);
      return;
    }
    router.dismiss();
    router.push(`/brews/${id}`);
  }

  async function onScan({ data }: BarcodeScanningResult) {
    if (outcome?.kind === "opening" || data === lastScan.current) return;
    lastScan.current = data;
    const scan = readScan(data, origins, publicWebOrigin);
    if (scan.kind === "other") {
      setOutcome({ kind: "notBrew" });
      return;
    }
    // Offline, the brew screen shows what this device already has.
    if (!online) {
      openBrew(scan.id);
      return;
    }
    setOutcome({ kind: "opening" });
    try {
      await api.getBrew(scan.id);
      openBrew(scan.id);
    } catch (error) {
      const failure = scanFailure(error);
      if (failure === "offline") openBrew(scan.id);
      else setOutcome(failure === "notOwned" ? { kind: "notOwned", webUrl: scan.webUrl } : { kind: "failed" });
    }
  }

  function scanAgain() {
    lastScan.current = null;
    setOutcome(null);
  }

  if (premium.isPending && online) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  if (premium.data && !premium.data.premiumEnabled) {
    return (
      <ScrollView onLayout={contentWidth.onLayout} contentContainerStyle={[styles.content, contentWidth.style]}>
        {/* Premium is not purchasable on Mobile: no prices or upgrade links. */}
        <Text style={styles.notice}>{t("mobileBrews.qr.scanPremium")}</Text>
      </ScrollView>
    );
  }

  if (!permission?.granted) {
    const blocked = permission !== null && !permission.canAskAgain;
    return (
      <ScrollView onLayout={contentWidth.onLayout} contentContainerStyle={[styles.content, contentWidth.style]}>
        <Text style={styles.body}>{t(blocked ? "mobileBrews.qr.cameraDenied" : "mobileBrews.qr.cameraNeeded")}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => void (blocked ? Linking.openSettings() : requestPermission())}
          style={styles.primary}
        >
          <Text style={styles.primaryText}>{t(blocked ? "mobileBrews.qr.openSettings" : "mobileBrews.qr.allowCamera")}</Text>
        </Pressable>
      </ScrollView>
    );
  }

  return (
    <View style={styles.screen}>
      <CameraView
        style={styles.camera}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
        onBarcodeScanned={outcome && outcome.kind !== "notBrew" ? undefined : (result) => void onScan(result)}
      />
      <View accessibilityLiveRegion="polite" style={styles.panel}>
        <View style={[styles.panelColumn, widthStyle]}>
          {outcome?.kind === "opening" ? (
            <View style={styles.row}>
              <ActivityIndicator color={colors.accent} />
              <Text style={styles.body}>{t("mobileBrews.qr.opening")}</Text>
            </View>
          ) : outcome?.kind === "notBrew" ? (
            <Text accessibilityRole="alert" style={styles.body}>{t("mobileBrews.qr.notBrew")}</Text>
          ) : outcome?.kind === "notOwned" ? (
            <>
              <Text accessibilityRole="alert" style={styles.body}>{t("mobileBrews.qr.notOwned")}</Text>
              <Pressable accessibilityRole="link" onPress={() => void openWebPageInApp(outcome.webUrl).catch(() => undefined)} style={styles.button}>
                <Text style={styles.buttonText}>{t("mobileBrews.qr.openWebsite")}</Text>
              </Pressable>
            </>
          ) : outcome?.kind === "failed" ? (
            <Text accessibilityRole="alert" style={styles.body}>{t("mobileBrews.qr.scanFailed")}</Text>
          ) : (
            <Text style={styles.body}>{t("mobileBrews.qr.scanHint")}</Text>
          )}
          {outcome && outcome.kind !== "opening" ? (
            <Pressable accessibilityRole="button" onPress={scanAgain} style={styles.button}>
              <Text style={styles.buttonText}>{t("mobileBrews.qr.scanAgain")}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

function createStyles(colors: typeof colorThemes.light) {
  return StyleSheet.create({
    screen: { backgroundColor: colors.background, flex: 1 },
    camera: { flex: 1 },
    panel: { backgroundColor: colors.surface, padding: spacing.lg, paddingBottom: spacing.xl },
    panelColumn: { gap: spacing.sm },
    centered: { alignItems: "center", flex: 1, justifyContent: "center" },
    content: { gap: spacing.md, padding: spacing.lg },
    body: { color: colors.text, fontSize: typography.size.body },
    notice: { borderColor: colors.border, borderRadius: radii.md, borderWidth: 1, color: colors.text, padding: spacing.md },
    row: { alignItems: "center", flexDirection: "row", gap: spacing.sm },
    primary: { alignItems: "center", backgroundColor: colors.accent, borderRadius: radii.md, justifyContent: "center", minHeight: 44, paddingHorizontal: spacing.lg },
    primaryText: { color: colors.onAccent, fontSize: typography.size.body, fontWeight: typography.weight.bold },
    button: { alignItems: "center", borderColor: colors.accent, borderRadius: radii.md, borderWidth: 1, justifyContent: "center", minHeight: 44, paddingHorizontal: spacing.lg },
    buttonText: { color: colors.text, fontSize: typography.size.body, fontWeight: typography.weight.bold }
  });
}
