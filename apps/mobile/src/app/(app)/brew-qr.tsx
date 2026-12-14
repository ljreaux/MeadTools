import { useQuery, useQueryClient } from "@tanstack/react-query";
import { File, Paths } from "expo-file-system";
import { useLocalSearchParams } from "expo-router";
import * as Sharing from "expo-sharing";
import { useRef, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { SvgXml } from "react-native-svg";
import type Svg from "react-native-svg";
import { useTranslation } from "react-i18next";

import { MeadToolsApiError } from "@meadtools/api-client";
import { generateOwnedBrewQr, type BrewQrResult } from "@meadtools/brew-domain/qr";
import { colorThemes, radii, spacing, typography } from "@meadtools/design-tokens";

import { Pressable } from "@/components/pressable";
import { publicWebOrigin } from "@/config/api";
import { useIsOnline } from "@/hooks/useIsOnline";
import { useThemeColors } from "@/hooks/useThemeColors";
import { useApiClient, useSession } from "@/providers/app-providers";
import { useScrollContentWidth } from "@/layout/use-content-width";

// Size of the hidden copy the PNG is drawn from, in points. toDataURL draws a
// view at its own size (times the screen scale on iOS); asking it for another
// size enlarges the canvas without scaling the code.
const PNG_POINTS = 512;

/**
 * The web's brew QR code on Mobile. The code is built on the device by the
 * shared generator, with the same URL, SVG and access checks as the web:
 * the brew must be in this account and Premium must be active, rechecked
 * before every share.
 */
export default function BrewQrScreen() {
  const contentWidth = useScrollContentWidth("readable", spacing.lg);
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const styles = createStyles(colors);
  const { brewId } = useLocalSearchParams<{ brewId?: string }>();
  const api = useApiClient();
  const queryClient = useQueryClient();
  const { session } = useSession();
  const online = useIsOnline();
  const svgRef = useRef<Svg>(null);
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState(false);

  function generate(): Promise<BrewQrResult> {
    return generateOwnedBrewQr(brewId ?? "", {
      publicBaseUrl: publicWebOrigin,
      ownsBrew: async (id) => {
        try {
          await queryClient.fetchQuery({ queryKey: ["brew", session?.id, id], queryFn: () => api.getBrew(id) });
          return true;
        } catch (error) {
          if (error instanceof MeadToolsApiError && (error.status === 403 || error.status === 404)) return false;
          throw error;
        }
      },
      premiumEnabled: async () =>
        (await queryClient.fetchQuery({
          queryKey: ["account-premium", session?.id],
          queryFn: () => api.getPremiumStatus(),
          staleTime: 0
        })).premiumEnabled
    }).catch((): BrewQrResult => ({ error: "failed" }));
  }

  const qr = useQuery({
    queryKey: ["brew-qr", session?.id, brewId],
    queryFn: generate,
    enabled: Boolean(session && brewId && online),
    gcTime: 0,
    retry: false
  });
  const result = qr.data;

  async function share(kind: "png" | "svg") {
    if (sharing) return;
    setSharing(true);
    setShareError(false);
    try {
      // Like the web's download: check access again right before sharing.
      const fresh = (await qr.refetch()).data;
      if (!fresh || !("svg" in fresh)) return;
      const name = fresh.filename.replace(/\.svg$/, kind === "png" ? ".png" : ".svg");
      const file = new File(Paths.cache, name);
      if (kind === "svg") {
        file.write(fresh.svg);
      } else {
        const view = svgRef.current;
        if (!view) throw new Error("QR code is not rendered");
        const base64 = await new Promise<string>((resolve) => view.toDataURL(resolve));
        file.write(base64, { encoding: "base64" });
      }
      await Sharing.shareAsync(file.uri, kind === "png"
        ? { mimeType: "image/png", UTI: "public.png" }
        : { mimeType: "image/svg+xml", UTI: "public.svg-image" });
    } catch {
      setShareError(true);
    } finally {
      setSharing(false);
    }
  }

  return (
    <ScrollView onLayout={contentWidth.onLayout} contentContainerStyle={[styles.content, contentWidth.style]} contentInsetAdjustmentBehavior="automatic">
      <Text style={styles.body}>{t("brews.qr.description")}</Text>
      {!online && !result ? (
        <Text style={styles.notice}>{t("mobileBrews.qr.offline")}</Text>
      ) : !result ? (
        <View accessibilityLiveRegion="polite" style={styles.row}>
          <ActivityIndicator color={colors.accent} />
          <Text style={styles.body}>{t("brews.qr.generating")}</Text>
        </View>
      ) : "svg" in result ? (
        <>
          <View accessibilityRole="image" accessibilityLabel={t("brews.qr.previewAlt")} style={styles.codeBox}>
            <SvgXml xml={result.svg} width="100%" height="100%" />
          </View>
          {/* A fixed-size copy off screen for the shared PNG. override is spread
              onto the inner <Svg>, which carries toDataURL. */}
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            pointerEvents="none"
            style={styles.pngSource}
          >
            <SvgXml xml={result.svg} override={{ ref: svgRef, width: PNG_POINTS, height: PNG_POINTS }} />
          </View>
          <Text selectable style={styles.url}>{result.url}</Text>
          <Text style={styles.muted}>{t("mobileBrews.qr.printHint")}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: sharing }}
            disabled={sharing}
            onPress={() => void share("png")}
            style={[styles.primary, sharing && styles.disabled]}
          >
            <Text style={styles.primaryText}>{t("mobileBrews.qr.shareImage")}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: sharing }}
            disabled={sharing}
            onPress={() => void share("svg")}
            style={[styles.button, sharing && styles.disabled]}
          >
            <Text style={styles.buttonText}>{t("mobileBrews.qr.shareSvg")}</Text>
          </Pressable>
          {shareError ? <Text accessibilityRole="alert" style={styles.notice}>{t("mobileBrews.qr.shareFailed")}</Text> : null}
        </>
      ) : (
        <View accessibilityLiveRegion="polite" style={styles.gap}>
          {/* Premium is not purchasable on Mobile: the web's message, without its upgrade link. */}
          <Text style={styles.notice}>{t(`brews.qr.${result.error}`)}</Text>
          {result.error === "failed" ? (
            <Pressable accessibilityRole="button" onPress={() => void qr.refetch()} style={styles.button}>
              <Text style={styles.buttonText}>{t("mobileBrews.retry")}</Text>
            </Pressable>
          ) : null}
        </View>
      )}
    </ScrollView>
  );
}

function createStyles(colors: typeof colorThemes.light) {
  return StyleSheet.create({
    content: { gap: spacing.md, padding: spacing.lg },
    body: { color: colors.text, fontSize: typography.size.body },
    muted: { color: colors.textMuted, fontSize: typography.size.caption },
    notice: { borderColor: colors.border, borderRadius: radii.md, borderWidth: 1, color: colors.text, padding: spacing.md },
    row: { alignItems: "center", flexDirection: "row", gap: spacing.sm },
    gap: { gap: spacing.sm },
    // White behind the code keeps the quiet zone in dark mode too.
    codeBox: { alignSelf: "center", aspectRatio: 1, backgroundColor: "#ffffff", borderRadius: radii.md, maxHeight: 320, maxWidth: 320, width: "80%" },
    pngSource: { height: PNG_POINTS, left: -10_000, position: "absolute", top: 0, width: PNG_POINTS },
    url: { color: colors.textMuted, fontSize: typography.size.caption, textAlign: "center" },
    primary: { alignItems: "center", backgroundColor: colors.accent, borderRadius: radii.md, justifyContent: "center", minHeight: 44, paddingHorizontal: spacing.lg },
    primaryText: { color: colors.onAccent, fontSize: typography.size.body, fontWeight: typography.weight.bold },
    button: { alignItems: "center", borderColor: colors.accent, borderRadius: radii.md, borderWidth: 1, justifyContent: "center", minHeight: 44, paddingHorizontal: spacing.lg },
    buttonText: { color: colors.text, fontSize: typography.size.body, fontWeight: typography.weight.bold },
    disabled: { opacity: 0.45 }
  });
}
