import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";

import type { PublicBrewListItemResponse } from "@meadtools/api-contract/contracts";
import { radii, spacing } from "@meadtools/design-tokens";

import { Button } from "@/components/button";
import { Pressable } from "@/components/pressable";
import { BrewCoverThumbnail } from "@/components/recipe-cover-thumbnail";
import { useRecipeStyles } from "@/components/recipe-view";
import { useApiClient } from "@/providers/app-providers";

import { publicBrewName } from "./public-brews";

/**
 * The brews their owners shared from a public recipe, as in the web's
 * Public brews section: name, stage and brewer, each opening a read-only
 * brew page. The server leaves out private brews and private recipes.
 */
export function PublicRecipeBrews({ recipeId }: { recipeId: number }) {
  const { t } = useTranslation();
  const { colors, styles } = useRecipeStyles();
  const api = useApiClient();
  const brews = useQuery({
    queryKey: ["public-recipe-brews", recipeId],
    queryFn: () => api.listPublicRecipeBrews(recipeId)
  });
  // As on the web, a cover column only when some brew has a cover.
  const covers = brews.data?.some((brew) => brew.cover_image_id) ?? false;

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.heading}>
        {t("publicBrews.title")}
      </Text>
      <Text style={styles.muted}>{t("publicBrews.description")}</Text>
      {brews.isPending ? (
        <ActivityIndicator
          accessibilityLabel={t("mobileCommunity.brewsLoading")}
          color={colors.accent}
        />
      ) : brews.isError ? (
        <>
          <Text style={styles.body}>{t("mobileCommunity.brewsError")}</Text>
          <Button
            label={t("mobileBrews.retry")}
            onPress={() => void brews.refetch()}
          />
        </>
      ) : brews.data.length ? (
        brews.data.map((brew) => (
          <PublicBrewRow
            key={brew.id}
            brew={brew}
            recipeId={recipeId}
            cover={covers}
          />
        ))
      ) : (
        <Text style={styles.body}>{t("publicBrews.empty")}</Text>
      )}
    </View>
  );
}

function PublicBrewRow({
  brew,
  recipeId,
  cover
}: {
  brew: PublicBrewListItemResponse;
  recipeId: number;
  cover: boolean;
}) {
  const { t } = useTranslation();
  const { colors, styles } = useRecipeStyles();
  const name = publicBrewName(brew, t("mobileBrews.untitled"));
  const meta = [
    t(`brewStage.${brew.stage}`),
    brew.owner?.displayName
      ? t("byUser", { public_username: brew.owner.displayName })
      : null
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Pressable
      accessibilityHint={t("publicBrews.viewBrew")}
      accessibilityLabel={`${name}, ${meta}`}
      accessibilityRole="link"
      onPress={() =>
        router.push({
          pathname: "/recipes/[id]/brews/[brewId]",
          params: { id: String(recipeId), brewId: brew.id }
        })
      }
      style={({ pressed }) => [
        rowStyles.row,
        { borderTopColor: colors.border },
        pressed && styles.pressed
      ]}
    >
      {cover ? (
        brew.cover_image_id ? (
          <BrewCoverThumbnail
            brewId={brew.id}
            coverId={brew.cover_image_id}
            publicView
            size={44}
          />
        ) : (
          <View
            importantForAccessibility="no"
            style={[rowStyles.blank, { borderColor: colors.border }]}
          />
        )
      ) : null}
      <View style={rowStyles.text}>
        <Text numberOfLines={2} style={styles.body}>
          {name}
        </Text>
        <Text style={styles.caption}>{meta}</Text>
      </View>
      <Text
        importantForAccessibility="no"
        style={[styles.heading, { color: colors.textMuted }]}
      >
        ›
      </Text>
    </Pressable>
  );
}

const rowStyles = StyleSheet.create({
  row: {
    alignItems: "center",
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: spacing.md,
    minHeight: 44,
    paddingTop: spacing.sm
  },
  blank: {
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    height: 44,
    width: 44
  },
  text: { flex: 1, gap: spacing.xs }
});
