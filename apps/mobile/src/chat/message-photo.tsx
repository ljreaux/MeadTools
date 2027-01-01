import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useState } from "react";
import { ActivityIndicator, Modal, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import type {
  ChatMessagePhotoResponse,
  ChatPhotoUpload
} from "@meadtools/api-contract/contracts";
import {
  colorThemes,
  radii,
  spacing,
  typography
} from "@meadtools/design-tokens";
import { AppSymbol } from "@/components/app-symbol";
import { Button } from "@/components/button";
import { Pressable } from "@/components/pressable";
import { useThemeColors } from "@/hooks/useThemeColors";
import { useApiClient, useSession } from "@/providers/app-providers";

export function photoDataUri(photo: ChatPhotoUpload) {
  return `data:${photo.content_type};base64,${photo.base64}`;
}

/** Links last 60 seconds and are never stored, so each is reused for less than that. */
function useChatPhotoUrl(
  photoId: string | undefined,
  variant: "image" | "thumbnail",
  enabled = true
) {
  const api = useApiClient();
  const { session } = useSession();
  return useQuery({
    queryKey: ["chat-photo", session?.id, photoId, variant],
    queryFn: () => api.getChatPhotoAccess(photoId!, variant),
    enabled: enabled && Boolean(photoId),
    staleTime: 45_000,
    gcTime: 0,
    refetchOnWindowFocus: false,
    retry: 1
  });
}

/**
 * The photo sent with a message: the saved copy, or the one this screen has
 * just sent while the server hasn't saved it. Opens full size.
 */
export function ChatMessagePhoto({
  saved,
  sent
}: {
  saved?: ChatMessagePhotoResponse | null;
  sent?: ChatPhotoUpload;
}) {
  const { colors } = useThemeColors();
  const styles = createStyles(colors);
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const photo = saved?.status === "saved" ? saved : undefined;
  const local = !photo && sent ? photoDataUri(sent) : undefined;
  const thumbnail = useChatPhotoUrl(photo?.id, "thumbnail");
  const full = useChatPhotoUrl(photo?.id, "image", open);
  const source = local ?? thumbnail.data?.url;
  const fullSource = local ?? full.data?.url;
  const notSaved = saved?.status === "not_saved";

  if (!photo && !local)
    return notSaved ? (
      <PhotoNote text={t("chatbotTest.photo.notSaved")} />
    ) : null;
  if (thumbnail.isError || (source && failedUrl === source)) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("brewImages.retry")}
        onPress={() => {
          setFailedUrl(null);
          void thumbnail.refetch();
        }}
      >
        <PhotoNote
          text={`${t("chatbotTest.photo.unavailable")} · ${t("brewImages.retry")}`}
        />
      </Pressable>
    );
  }
  return (
    <>
      <Pressable
        accessibilityRole="imagebutton"
        accessibilityLabel={t("chatbotTest.photo.open")}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.thumbnail,
          photo && {
            aspectRatio: Math.max(
              0.6,
              Math.min(1.8, photo.width / photo.height)
            )
          },
          pressed && styles.dim
        ]}
      >
        {source ? (
          <Image
            source={{ uri: source }}
            style={styles.fill}
            contentFit="cover"
            cachePolicy="none"
            onError={() => setFailedUrl(source)}
          />
        ) : (
          <ActivityIndicator
            accessibilityLabel={t("chatbotTest.photo.loading")}
            color={colors.accent}
          />
        )}
      </Pressable>
      {notSaved ? <PhotoNote text={t("chatbotTest.photo.notSaved")} /> : null}
      <Modal
        visible={open}
        animationType="slide"
        onRequestClose={() => setOpen(false)}
      >
        <View
          style={[
            styles.viewer,
            {
              paddingTop: insets.top + spacing.md,
              paddingBottom: insets.bottom + spacing.md
            }
          ]}
        >
          <View style={styles.viewerPhoto}>
            {fullSource ? (
              <Image
                accessible
                accessibilityLabel={t("chatbotTest.photo.alt")}
                source={{ uri: fullSource }}
                style={styles.fill}
                contentFit="contain"
                cachePolicy="none"
              />
            ) : full.isError ? (
              <Text style={styles.noteText}>
                {t("chatbotTest.photo.unavailable")}
              </Text>
            ) : (
              <ActivityIndicator
                accessibilityLabel={t("chatbotTest.photo.loading")}
                color={colors.accent}
              />
            )}
          </View>
          <Button
            label={t("mobileBrews.photos.close")}
            onPress={() => setOpen(false)}
          />
        </View>
      </Modal>
    </>
  );
}

function PhotoNote({ text }: { text: string }) {
  const { colors } = useThemeColors();
  const styles = createStyles(colors);
  return (
    <View style={styles.note}>
      <AppSymbol
        name={{ ios: "photo", android: "hide_image" }}
        size={14}
        tintColor={colors.textMuted}
      />
      <Text style={styles.noteText}>{text}</Text>
    </View>
  );
}

function createStyles(colors: typeof colorThemes.light) {
  return StyleSheet.create({
    thumbnail: {
      width: 180,
      aspectRatio: 1,
      borderRadius: radii.lg,
      overflow: "hidden",
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border
    },
    fill: { width: "100%", height: "100%" },
    dim: { opacity: 0.6 },
    viewer: {
      flex: 1,
      gap: spacing.md,
      paddingHorizontal: spacing.lg,
      backgroundColor: colors.background
    },
    viewerPhoto: { flex: 1, alignItems: "center", justifyContent: "center" },
    note: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.xs,
      minHeight: 32,
      paddingHorizontal: spacing.md,
      borderRadius: radii.md,
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: colors.border
    },
    noteText: { color: colors.textMuted, fontSize: typography.size.caption }
  });
}
