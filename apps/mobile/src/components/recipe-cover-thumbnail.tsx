import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";

import { MeadToolsApiError } from "@meadtools/api-client";
import { radii } from "@meadtools/design-tokens";

import { useThemeColors } from "@/hooks/useThemeColors";
import { useApiClient } from "@/providers/app-providers";

/** Signed photo URLs last 60 seconds; read a fresh one before that. */
const ACCESS_STALE_MS = 45_000;

/**
 * A small cover beside a list row, like the web's card thumbnail. `publicView`
 * reads another account's public recipe; the server rechecks visibility. A
 * missing or failed cover leaves a plain tile so rows keep their alignment.
 */
export function RecipeCoverThumbnail({
  recipeId,
  coverId,
  publicView = false,
  size = 56
}: {
  recipeId: number;
  coverId: string;
  publicView?: boolean;
  size?: number;
}) {
  const api = useApiClient();
  const { colors } = useThemeColors();
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const cover = useQuery({
    queryKey: ["recipe-cover-thumbnail", recipeId, coverId, publicView],
    staleTime: ACCESS_STALE_MS,
    retry: false,
    queryFn: async () => {
      try {
        const image = await api.getRecipeCover(recipeId, { public: publicView });
        if (!image) return null;
        const { url } = await api.getRecipeImageAccess(recipeId, image.id, { public: publicView, variant: "thumbnail" });
        return url;
      } catch (error) {
        if (error instanceof MeadToolsApiError && (error.status === 403 || error.status === 404)) return null;
        throw error;
      }
    }
  });

  const tile = [styles.tile, { backgroundColor: colors.background, borderColor: colors.border, height: size, width: size }];
  const url = cover.data;
  if (!url || url === failedUrl) return <View importantForAccessibility="no" style={tile} />;
  return (
    <Image
      accessible={false}
      // The URL changes on every read; the cover id names the same picture.
      source={{ uri: url, cacheKey: `recipe-cover-thumbnail:${coverId}` }}
      cachePolicy="memory"
      contentFit="cover"
      onError={() => setFailedUrl(url)}
      style={tile}
      transition={150}
    />
  );
}

const styles = StyleSheet.create({
  tile: { borderRadius: radii.md, borderWidth: StyleSheet.hairlineWidth }
});
