import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  View
} from "react-native";
import { useTranslation } from "react-i18next";

import { listedRecipeGravities } from "@meadtools/core/recipe";
import { spacing } from "@meadtools/design-tokens";

import { TextField } from "@/components/text-field";
import { Button } from "@/components/button";
import { Pressable } from "@/components/pressable";
import { RatingMugs, ratingSummaryLabel } from "@/components/rating-mugs";
import { RecipeCoverThumbnail } from "@/components/recipe-cover-thumbnail";
import { RecipeLoadStatus, useRecipeStyles } from "@/components/recipe-view";
import { useSplitLayout } from "@/layout/split-layout";
import { useScrollContentWidth } from "@/layout/use-content-width";
import { useApiClient } from "@/providers/app-providers";
import {
  mergePublicRecipePages,
  nextPublicRecipePage,
  PUBLIC_RECIPES_PAGE_SIZE,
  PUBLIC_RECIPES_SEARCH_DELAY_MS,
  publicRecipeAuthor,
  publicRecipeSearch,
  type PublicRecipe
} from "@/recipes/public-recipes";
import { formatCalculatorResult } from "@/tools/calculator-input";

/**
 * Public recipes from every brewer, newest first, like the web's Public
 * Recipes page. Search runs on the server (recipe name or username) and more
 * recipes load as the list scrolls, instead of the web's page numbers.
 */
export function PublicRecipeList({ header }: { header: ReactNode }) {
  const { t } = useTranslation();
  const { colors, styles } = useRecipeStyles();
  const contentWidth = useScrollContentWidth("wide", spacing.lg);
  const api = useApiClient();
  const listRef = useRef<FlatList<PublicRecipe>>(null);
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");

  // Search after a pause in typing; the keyboard's search key searches at once.
  useEffect(() => {
    const timer = setTimeout(
      () => setSearch(publicRecipeSearch(input)),
      PUBLIC_RECIPES_SEARCH_DELAY_MS
    );
    return () => clearTimeout(timer);
  }, [input]);
  useEffect(() => {
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [search]);

  const recipes = useInfiniteQuery({
    queryKey: ["public-recipes", search],
    queryFn: ({ pageParam }) =>
      api.listPublicRecipes({
        page: pageParam,
        limit: PUBLIC_RECIPES_PAGE_SIZE,
        query: search
      }),
    initialPageParam: 1,
    getNextPageParam: nextPublicRecipePage
  });
  const pages = recipes.data?.pages;
  const items = useMemo(() => mergePublicRecipePages(pages ?? []), [pages]);
  const total = pages?.[0]?.totalCount ?? 0;
  const searching = search !== "";
  const loadMore = () => {
    if (
      recipes.hasNextPage &&
      !recipes.isFetchingNextPage &&
      !recipes.isFetchNextPageError
    ) {
      void recipes.fetchNextPage();
    }
  };
  const renderItem = useCallback(
    ({ item }: { item: PublicRecipe }) => <PublicRecipeRow recipe={item} />,
    []
  );
  const searchLabel = t("mobileCommunity.search");

  return (
    <FlatList
      ref={listRef}
      data={items}
      keyExtractor={(recipe) => String(recipe.id)}
      onLayout={contentWidth.onLayout}
      contentContainerStyle={[
        styles.content,
        listStyles.content,
        contentWidth.style
      ]}
      contentInsetAdjustmentBehavior="automatic"
      style={styles.screen}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      refreshing={recipes.isRefetching && !recipes.isFetchingNextPage}
      onRefresh={() => void recipes.refetch()}
      onEndReached={loadMore}
      onEndReachedThreshold={0.5}
      stickyHeaderIndices={[0]}
      // Android's default clipping detaches every row beneath a sticky header.
      removeClippedSubviews={false}
      initialNumToRender={10}
      windowSize={9}
      ListHeaderComponent={
        <View
          style={[listStyles.controls, { backgroundColor: colors.background }]}
        >
          {header}
          <TextField
            accessibilityLabel={searchLabel}
            autoCapitalize="none"
            autoCorrect={false}
            clearButtonMode="while-editing"
            onChangeText={setInput}
            onSubmitEditing={() => setSearch(publicRecipeSearch(input))}
            placeholder={searchLabel}
            returnKeyType="search"
            value={input}
          />
          {/* An empty result explains itself below, without a "0 matches" line. */}
          {total ? (
            <Text accessibilityLiveRegion="polite" style={styles.caption}>
              {t(
                searching
                  ? "mobileCommunity.matchCount"
                  : "mobileCommunity.publicCount",
                { count: total }
              )}
            </Text>
          ) : null}
        </View>
      }
      ListEmptyComponent={
        pages && searching ? (
          <View style={styles.card}>
            <Text style={styles.body}>{t("mobileCommunity.noMatches")}</Text>
            <Button
              label={t("mobileRecipes.clearSearch")}
              onPress={() => {
                setInput("");
                setSearch("");
              }}
            />
          </View>
        ) : (
          <RecipeLoadStatus
            loading={recipes.isPending}
            error={recipes.error}
            message={t(
              recipes.isError
                ? "mobileCommunity.listError"
                : "mobileCommunity.empty"
            )}
            retry={() => void recipes.refetch()}
          />
        )
      }
      ListFooterComponent={
        recipes.isFetchingNextPage ? (
          <ActivityIndicator
            accessibilityLabel={t("mobileCommunity.loadingMore")}
            color={colors.accent}
            style={listStyles.footer}
          />
        ) : recipes.isFetchNextPageError ? (
          <View style={[styles.card, listStyles.footer]}>
            <Text accessibilityRole="alert" style={styles.body}>
              {t("mobileCommunity.loadMoreError")}
            </Text>
            <Button
              label={t("mobileBrews.retry")}
              onPress={() => void recipes.fetchNextPage()}
            />
          </View>
        ) : null
      }
      renderItem={renderItem}
    />
  );
}

const PublicRecipeRow = memo(function PublicRecipeRow({
  recipe
}: {
  recipe: PublicRecipe;
}) {
  const { t, i18n } = useTranslation();
  const { colors, styles } = useRecipeStyles();
  const { open, selectedId } = useSplitLayout();
  const selected = String(recipe.id) === selectedId;
  const name = recipe.name.trim() || t("untitledRecipe");
  const byLine = t("byUser", {
    public_username:
      publicRecipeAuthor(recipe) ?? t("mobileCommunity.anonymous")
  });
  const { og, fg } = listedRecipeGravities(recipe);
  const gravity = (value: number) =>
    formatCalculatorResult(i18n.language, value, 3, true);
  const gravities = [
    og !== null ? t("mobileRecipes.rowOg", { value: gravity(og) }) : null,
    fg !== null ? t("mobileCommunity.rowFg", { value: gravity(fg) }) : null
  ]
    .filter(Boolean)
    .join(" · ");
  const rating = ratingSummaryLabel(
    t,
    i18n.language,
    recipe.averageRating,
    recipe.numberOfRatings
  );

  return (
    <Pressable
      accessibilityLabel={[name, byLine, rating, gravities]
        .filter(Boolean)
        .join(", ")}
      accessibilityRole="link"
      accessibilityState={{ selected }}
      onPress={() =>
        open({ pathname: "/recipes/[id]", params: { id: String(recipe.id) } })
      }
      style={({ pressed }) => [
        styles.card,
        listStyles.row,
        selected && [listStyles.selected, { borderColor: colors.accent }],
        pressed && styles.pressed
      ]}
    >
      {recipe.cover_image_id ? (
        <RecipeCoverThumbnail
          coverId={recipe.cover_image_id}
          publicView
          recipeId={recipe.id}
        />
      ) : null}
      <View style={listStyles.rowText}>
        <Text numberOfLines={2} style={styles.heading}>
          {name}
        </Text>
        <Text numberOfLines={1} style={styles.caption}>
          {byLine}
        </Text>
        <View style={listStyles.meta}>
          <RatingMugs
            average={recipe.averageRating}
            count={recipe.numberOfRatings}
          />
          {gravities ? <Text style={styles.caption}>{gravities}</Text> : null}
        </View>
      </View>
      <Text
        importantForAccessibility="no"
        style={[styles.heading, { color: colors.textMuted }]}
      >
        ›
      </Text>
    </Pressable>
  );
});

const listStyles = StyleSheet.create({
  content: { gap: spacing.sm, paddingTop: 0 },
  controls: {
    gap: spacing.sm,
    paddingBottom: spacing.sm,
    paddingTop: spacing.lg
  },
  footer: { marginVertical: spacing.md },
  row: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.md,
    paddingVertical: spacing.md
  },
  // A thicker border, with the padding taking up the difference.
  selected: {
    borderWidth: 2,
    paddingHorizontal: spacing.lg - 1,
    paddingVertical: spacing.md - 1
  },
  rowText: { flex: 1, gap: spacing.xs },
  meta: {
    alignItems: "center",
    columnGap: spacing.md,
    flexDirection: "row",
    flexWrap: "wrap",
    rowGap: spacing.xs
  }
});
