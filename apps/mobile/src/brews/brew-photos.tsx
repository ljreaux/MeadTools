import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import { Image } from "expo-image";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { ActivityIndicator, Alert, Modal, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { useTranslation } from "react-i18next";

import type { BrewImageResponse, CreateBrewImageRequestBody } from "@meadtools/api-contract/contracts";
import { colorThemes, radii, spacing, typography } from "@meadtools/design-tokens";

import { Pressable } from "@/components/pressable";
import { useIsOnline } from "@/hooks/useIsOnline";
import { useThemeColors } from "@/hooks/useThemeColors";
import { useApiClient, useSession } from "@/providers/app-providers";
import { useScrollContentWidth } from "@/layout/use-content-width";

import { photoAccess, photoErrorCode, preparePhotoUpload } from "./brew-photos-logic";
import { numberFormat } from "@/number-format";

type Stage = "idle" | "processing" | "uploading";

// Public reads get their own entries; refreshing by brew clears both.
const keys = {
  images: (userId: unknown, brewId: string, publicView = false) => ["brew-images", userId, brewId, publicView] as const,
  cover: (userId: unknown, brewId: string, publicView = false) => ["brew-cover", userId, brewId, publicView] as const,
  access: (userId: unknown, brewId: string, publicView = false) => ["brew-image-access", userId, brewId, publicView] as const
};

/** What another brewer's public photos allow: looking only. */
const READ_ONLY_ACCESS: ReturnType<typeof photoAccess> = {
  canUpload: false,
  atLimit: false,
  premiumRequired: false,
  uploadsUnavailable: false,
  canSetCover: false
};

/**
 * Reloads a brew's photos, cover and signed URLs, so pulling to refresh
 * also picks up Premium starting or ending.
 */
export function useRefreshBrewPhotos(brewId: string | undefined) {
  const { session } = useSession();
  const queryClient = useQueryClient();
  return () => {
    if (!brewId) return Promise.resolve();
    return Promise.all(
      [keys.images, keys.cover, keys.access].map((key) =>
        queryClient.invalidateQueries({ queryKey: key(session?.id, brewId).slice(0, 3) })
      )
    );
  };
}

/** A short-lived signed URL for one photo. URLs are never stored or shared. */
function usePhotoUrl(brewId: string, imageId: string, variant: "image" | "thumbnail", publicView: boolean) {
  const api = useApiClient();
  const { session } = useSession();
  return useQuery({
    queryKey: [...keys.access(session?.id, brewId, publicView), imageId, variant],
    queryFn: () => api.getBrewImageAccess(brewId, imageId, variant, { public: publicView }),
    staleTime: 30_000,
    gcTime: 0,
    retry: 1
  });
}

function Photo({
  brewId,
  image,
  variant,
  style,
  label,
  publicView
}: {
  brewId: string;
  image: BrewImageResponse;
  variant: "image" | "thumbnail";
  style: object;
  label: string;
  publicView: boolean;
}) {
  const { colors } = useThemeColors();
  const { t } = useTranslation();
  const access = usePhotoUrl(brewId, image.id, variant, publicView);
  const [failed, setFailed] = useState<string | null>(null);
  if (access.isError || (access.data && failed === access.data.url)) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("brewImages.retry")}
        onPress={() => {
          setFailed(null);
          void access.refetch();
        }}
        style={[style, { alignItems: "center", justifyContent: "center", backgroundColor: colors.surface }]}
      >
        <Text style={{ color: colors.textMuted, textAlign: "center" }}>{t("brewImages.retry")}</Text>
      </Pressable>
    );
  }
  if (!access.data) {
    return (
      <View style={[style, { alignItems: "center", justifyContent: "center", backgroundColor: colors.surface }]}>
        <ActivityIndicator accessibilityLabel={t("brewImages.loading")} color={colors.accent} />
      </View>
    );
  }
  return (
    <Image
      accessible
      accessibilityLabel={label}
      source={{ uri: access.data.url }}
      style={style}
      contentFit="cover"
      cachePolicy="none"
      onError={() => setFailed(access.data!.url)}
    />
  );
}

/**
 * The brew's cover photo, shown after the brew detail header as on the web.
 * `publicView` reads another brewer's public brew; the server rechecks it.
 */
export function BrewCover({ brewId, publicView = false }: { brewId: string; publicView?: boolean }) {
  const api = useApiClient();
  const { session } = useSession();
  const online = useIsOnline();
  const { t } = useTranslation();
  const cover = useQuery({
    queryKey: keys.cover(session?.id, brewId, publicView),
    queryFn: () => api.getBrewCover(brewId, { public: publicView }),
    enabled: online,
    retry: 1
  });
  const image = cover.data?.image;
  if (!image) return null;
  return (
    <Photo
      brewId={brewId}
      image={image}
      variant="image"
      style={coverStyle}
      label={image.caption || t("coverImages.title")}
      publicView={publicView}
    />
  );
}

const coverStyle = { width: "100%", aspectRatio: 16 / 9, borderRadius: radii.lg } as const;

/**
 * The web's brew Photos section on Mobile: the gallery, adding a photo from
 * the camera or library (optionally as the cover), choosing or removing the
 * cover, and removing photos. Online only. `publicView` shows another
 * brewer's public photos with none of the owner's controls.
 */
export function BrewPhotos({ brewId, publicView = false }: { brewId: string; publicView?: boolean }) {
  const contentWidth = useScrollContentWidth("readable", spacing.xl);
  const api = useApiClient();
  const { session } = useSession();
  const queryClient = useQueryClient();
  const online = useIsOnline();
  const { colors } = useThemeColors();
  const styles = createStyles(colors);
  const { t, i18n } = useTranslation();
  const [stage, setStage] = useState<Stage>("idle");
  const [error, setError] = useState<string | null>(null);
  // Kept after a failure so Retry resends the same operation ID.
  const [pending, setPending] = useState<CreateBrewImageRequestBody | null>(null);
  const [asCover, setAsCover] = useState(false);
  const [selected, setSelected] = useState<BrewImageResponse | null>(null);
  const [busy, setBusy] = useState(false);

  const images = useQuery({
    queryKey: keys.images(session?.id, brewId, publicView),
    queryFn: () => api.listBrewImages(brewId, { public: publicView }),
    enabled: online,
    retry: 1
  });
  const cover = useQuery({
    queryKey: keys.cover(session?.id, brewId, publicView),
    queryFn: () => api.getBrewCover(brewId, { public: publicView }),
    enabled: online,
    retry: 1
  });
  const list = images.data?.images ?? [];
  const access = publicView
    ? READ_ONLY_ACCESS
    : photoAccess({
        canUpload: images.data?.can_upload ?? false,
        canSetCover: cover.data?.can_set ?? false,
        imageCount: list.length
      });
  const coverId = cover.data?.image?.id ?? null;

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: keys.images(session?.id, brewId) }),
      queryClient.invalidateQueries({ queryKey: keys.cover(session?.id, brewId) }),
      queryClient.invalidateQueries({ queryKey: ["brews", session?.id] })
    ]);
  }

  async function upload(body: CreateBrewImageRequestBody) {
    setStage("uploading");
    setError(null);
    setPending(body);
    try {
      await api.uploadBrewImage(brewId, body);
      setPending(null);
      setAsCover(false);
      await refresh();
    } catch (cause) {
      setError(t(`brewImages.errors.${photoErrorCode(cause)}`));
    } finally {
      setStage("idle");
    }
  }

  async function pick(source: "camera" | "library") {
    if (stage !== "idle") return;
    setError(null);
    // The system photo picker needs no library permission; only the camera asks.
    if (source === "camera" && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
      setError(t("mobileBrews.photos.cameraDenied"));
      return;
    }
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 1, exif: false };
    const result =
      source === "camera" ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    const asset = result.canceled ? null : result.assets[0];
    if (!asset) return;
    setStage("processing");
    try {
      const prepared = await preparePhotoUpload(asset, async (size, quality) => {
        const rendered = await ImageManipulator.manipulate(asset.uri).resize(size).renderAsync();
        const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: quality, base64: true });
        return saved.base64;
      });
      await upload({
        ...prepared,
        operation_id: Crypto.randomUUID(),
        caption: "",
        ...(asCover && access.canSetCover ? { set_as_cover: true } : {})
      });
    } catch (cause) {
      setError(t(`brewImages.errors.${photoErrorCode(cause)}`));
      setStage("idle");
    }
  }

  async function act(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      await refresh();
    } catch (cause) {
      setError(t(`brewImages.errors.${photoErrorCode(cause)}`));
    } finally {
      setBusy(false);
    }
  }

  function confirmRemove(image: BrewImageResponse) {
    Alert.alert(t("brewImages.removeTitle"), t("brewImages.removeDescription"), [
      { text: t("cancel"), style: "cancel" },
      {
        text: t("brewImages.remove"),
        style: "destructive",
        onPress: () => {
          setSelected(null);
          void act(() => api.deleteBrewImage(brewId, image.id));
        }
      }
    ]);
  }

  const usedMb = numberFormat(i18n.language, { maximumFractionDigits: 1, minimumFractionDigits: 1 }).format(
    (images.data?.used_bytes ?? 0) / 1024 / 1024
  );

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.heading}>{t("brewImages.title")}</Text>

      {!online ? (
        <Text style={styles.muted}>{t("mobileBrews.photos.offline")}</Text>
      ) : images.isPending ? (
        <ActivityIndicator accessibilityLabel={t("brewImages.loading")} color={colors.accent} />
      ) : images.isError ? (
        <Pressable accessibilityRole="button" onPress={() => void images.refetch()} style={styles.button}>
          <Text style={styles.buttonText}>{t("brewImages.retry")}</Text>
        </Pressable>
      ) : (
        <>
          {access.premiumRequired ? <Text style={styles.muted}>{t("brewImages.errors.PREMIUM_REQUIRED")}</Text> : null}
          {access.uploadsUnavailable ? <Text style={styles.notice}>{t("brewImages.unavailable")}</Text> : null}
          {access.atLimit ? <Text style={styles.notice}>{t("brewImages.errors.BREW_IMAGE_LIMIT")}</Text> : null}

          {access.canUpload ? (
            <View style={styles.uploadBox}>
              <View style={styles.actions}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ disabled: stage !== "idle" }}
                  disabled={stage !== "idle"}
                  onPress={() => void pick("camera")}
                  style={[styles.primary, stage !== "idle" && styles.disabled]}
                >
                  <Text style={styles.primaryText}>{t("mobileBrews.photos.takePhoto")}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ disabled: stage !== "idle" }}
                  disabled={stage !== "idle"}
                  onPress={() => void pick("library")}
                  style={[styles.button, stage !== "idle" && styles.disabled]}
                >
                  <Text style={styles.buttonText}>{t("mobileBrews.photos.choosePhoto")}</Text>
                </Pressable>
              </View>
              {access.canSetCover ? (
                <Pressable
                  accessibilityRole="switch"
                  accessibilityState={{ checked: asCover }}
                  onPress={() => setAsCover(!asCover)}
                  style={styles.switchRow}
                >
                  <Text style={[styles.body, styles.grow]}>{t("mobileBrews.photos.uploadAsCover")}</Text>
                  <Switch
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                    value={asCover}
                    onValueChange={setAsCover}
                  />
                </Pressable>
              ) : null}
              <Text style={styles.muted}>{t("brewImages.limits")}</Text>
              <Text style={styles.muted}>{t("brewImages.usage", { used: usedMb })}</Text>
            </View>
          ) : null}

          {stage !== "idle" ? (
            <View accessibilityLiveRegion="polite" style={styles.progress}>
              <ActivityIndicator color={colors.accent} />
              <Text style={styles.body}>{t(stage === "processing" ? "brewImages.processing" : "brewImages.uploading")}</Text>
            </View>
          ) : null}
          {/* The Premium notice above already says it once a refresh shows Premium has ended. */}
          {error && !(access.premiumRequired && error === t("brewImages.errors.PREMIUM_REQUIRED")) ? (
            <View accessibilityLiveRegion="polite" style={styles.errorBox}>
              <Text accessibilityRole="alert" style={styles.body}>{error}</Text>
              {pending && stage === "idle" && access.canUpload ? (
                <Pressable accessibilityRole="button" onPress={() => void upload(pending)} style={styles.button}>
                  <Text style={styles.buttonText}>{t("brewImages.retryUpload")}</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {list.length ? (
            <View style={styles.grid}>
              {list.map((image) => {
                const label = image.entry_id && !image.entry_hidden
                  ? image.entry_title || t("brewImages.entryPhoto")
                  : t("brewImages.brewPhoto");
                return (
                  <Pressable
                    key={image.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${t("brewImages.openPhoto")}: ${label}${image.id === coverId ? `, ${t("coverImages.selected")}` : ""}`}
                    onPress={() => setSelected(image)}
                    style={styles.tile}
                  >
                    <Photo brewId={brewId} image={image} variant="thumbnail" style={styles.thumb} label={label} publicView={publicView} />
                    {image.id === coverId ? <Text style={styles.badge}>{t("coverImages.selected")}</Text> : null}
                  </Pressable>
                );
              })}
            </View>
          ) : access.premiumRequired ? null : (
            // The Premium notice already covers a free account with no photos.
            <Text style={styles.muted}>{t("brewImages.empty")}</Text>
          )}
        </>
      )}

      <Modal visible={selected !== null} animationType="slide" onRequestClose={() => setSelected(null)}>
        {selected ? (
          <ScrollView style={styles.modal} onLayout={contentWidth.onLayout} contentContainerStyle={[styles.modalContent, contentWidth.style]}>
            <Text accessibilityRole="header" style={styles.heading}>{t("brewImages.photoAlt")}</Text>
            <Photo
              brewId={brewId}
              image={selected}
              variant="image"
              style={{ width: "100%", aspectRatio: selected.width / selected.height, borderRadius: radii.lg }}
              label={selected.caption || t("brewImages.photoAlt")}
              publicView={publicView}
            />
            {selected.caption ? <Text style={styles.body}>{selected.caption}</Text> : null}
            {publicView ? null : selected.id === coverId ? (
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => void act(() => api.setBrewCover(brewId, null))}
                style={[styles.button, busy && styles.disabled]}
              >
                <Text style={styles.buttonText}>{t("coverImages.remove")}</Text>
              </Pressable>
            ) : access.canSetCover ? (
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => void act(() => api.setBrewCover(brewId, selected.id))}
                style={[styles.primary, busy && styles.disabled]}
              >
                <Text style={styles.primaryText}>{t("coverImages.usePhoto")}</Text>
              </Pressable>
            ) : null}
            {publicView ? null : (
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => confirmRemove(selected)}
                style={[styles.button, styles.danger, busy && styles.disabled]}
              >
                <Text style={[styles.buttonText, { color: colors.error }]}>{t("brewImages.remove")}</Text>
              </Pressable>
            )}
            <Pressable accessibilityRole="button" onPress={() => setSelected(null)} style={styles.button}>
              <Text style={styles.buttonText}>{t("mobileBrews.photos.close")}</Text>
            </Pressable>
          </ScrollView>
        ) : null}
      </Modal>
    </View>
  );
}

function createStyles(colors: typeof colorThemes.light) {
  return StyleSheet.create({
    card: {
      borderColor: colors.border,
      borderRadius: radii.lg,
      borderWidth: 1,
      backgroundColor: colors.surface,
      gap: spacing.md,
      padding: spacing.lg
    },
    heading: { color: colors.text, fontSize: typography.size.action, fontWeight: typography.weight.bold },
    body: { color: colors.text, fontSize: typography.size.body },
    muted: { color: colors.textMuted, fontSize: typography.size.caption },
    notice: { borderColor: colors.border, borderRadius: radii.md, borderWidth: 1, color: colors.text, padding: spacing.md },
    uploadBox: { gap: spacing.sm },
    actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
    primary: { alignItems: "center", backgroundColor: colors.accent, borderRadius: radii.md, justifyContent: "center", minHeight: 44, paddingHorizontal: spacing.lg },
    primaryText: { color: colors.background, fontSize: typography.size.body, fontWeight: typography.weight.bold },
    button: { alignItems: "center", borderColor: colors.accent, borderRadius: radii.md, borderWidth: 1, justifyContent: "center", minHeight: 44, paddingHorizontal: spacing.lg },
    buttonText: { color: colors.text, fontSize: typography.size.body, fontWeight: typography.weight.bold },
    danger: { borderColor: colors.error },
    disabled: { opacity: 0.45 },
    switchRow: { alignItems: "center", flexDirection: "row", gap: spacing.md, minHeight: 44 },
    grow: { flex: 1 },
    progress: { alignItems: "center", flexDirection: "row", gap: spacing.sm },
    errorBox: { borderColor: colors.error, borderRadius: radii.md, borderWidth: 1, gap: spacing.sm, padding: spacing.md },
    grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
    tile: { width: "31%", gap: spacing.xs },
    thumb: { width: "100%", aspectRatio: 1, borderRadius: radii.md },
    badge: { color: colors.text, fontSize: typography.size.caption, fontWeight: typography.weight.bold },
    modal: { backgroundColor: colors.background, flex: 1 },
    modalContent: { gap: spacing.md, padding: spacing.xl, paddingTop: spacing.xl * 2 }
  });
}
