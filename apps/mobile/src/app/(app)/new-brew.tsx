import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import { router, useLocalSearchParams, useNavigation } from "expo-router";
import {
  ActivityIndicator,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  View
} from "react-native";
import { useTranslation } from "react-i18next";

import { MeadToolsApiError } from "@meadtools/api-client";
import {
  newBrewName,
  searchNewBrewRecipes,
  type NewBrewRecipeOption
} from "@meadtools/brew-domain/new-brew";
import {
  colorThemes,
  radii,
  spacing,
  typography
} from "@meadtools/design-tokens";

import { TextField } from "@/components/text-field";
import { Button } from "@/components/button";
import { isConnectionError } from "@/api/errors";
import { Pressable } from "@/components/pressable";
import { useIsOnline } from "@/hooks/useIsOnline";
import { useThemeColors } from "@/hooks/useThemeColors";
import { useApiClient, useSession } from "@/providers/app-providers";
import { KeyboardInsetView } from "@/layout/keyboard-inset";
import { openInSplitTabFromModal } from "@/layout/split-layout";
import { useSplitLayoutMode } from "@/layout/use-window-class";
import { useScrollContentWidth } from "@/layout/use-content-width";

type CreateFailure = "offline" | "session" | "notFound" | "failed";

function failureFor(error: unknown): CreateFailure {
  if (isConnectionError(error)) return "offline";
  if (error instanceof MeadToolsApiError) {
    if (error.status === 401) return "session";
    if (error.status === 404) return "notFound";
  }
  return "failed";
}

/** The recipe a recipe page asked to brew, when its id is valid. */
function presetRecipe(
  params: { recipeId?: string; recipeName?: string },
  untitled: string
): NewBrewRecipeOption | null {
  const id =
    typeof params.recipeId === "string" && /^[1-9]\d*$/.test(params.recipeId)
      ? Number(params.recipeId)
      : NaN;
  if (!Number.isSafeInteger(id)) return null;
  const name =
    typeof params.recipeName === "string" ? params.recipeName.trim() : "";
  return { id, name: name || untitled };
}

export default function NewBrewScreen() {
  const contentWidth = useScrollContentWidth("readable", spacing.xl);
  const { colors } = useThemeColors();
  const styles = createStyles(colors);
  const { t } = useTranslation();
  const apiClient = useApiClient();
  const { session } = useSession();
  const queryClient = useQueryClient();
  const navigation = useNavigation();
  const online = useIsOnline();
  const splitMode = useSplitLayoutMode();
  // A recipe page (another brewer's public recipe) opens this for one recipe.
  const params = useLocalSearchParams<{
    recipeId?: string;
    recipeName?: string;
  }>();
  const preset = presetRecipe(params, t("untitledRecipe"));

  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<NewBrewRecipeOption | null>(preset);
  const [nameDraft, setNameDraft] = useState(preset?.name ?? "");
  const [failure, setFailure] = useState<CreateFailure | null>(null);
  // A second tap before the first request settles must not start a second brew.
  const inFlight = useRef(false);
  // Starting the same recipe again after a lost reply sends the same ID, so the
  // server returns the brew it already made instead of a second one.
  const brewId = useRef<{ recipeId: number; id: string } | null>(null);

  const recipesQuery = useQuery({
    queryKey: ["recipes", session?.id],
    queryFn: () => apiClient.listRecipes(),
    enabled: Boolean(session) && !preset,
    select: (recipes): NewBrewRecipeOption[] =>
      recipes.map((recipe) => ({
        id: recipe.id,
        name: recipe.name.trim() || t("untitledRecipe")
      }))
  });
  const recipes = useMemo(
    () => searchNewBrewRecipes(recipesQuery.data ?? [], search),
    [recipesQuery.data, search]
  );

  const create = useMutation({
    mutationFn: (recipe: NewBrewRecipeOption) => {
      if (brewId.current?.recipeId !== recipe.id)
        brewId.current = { recipeId: recipe.id, id: Crypto.randomUUID() };
      return apiClient.createBrew({
        recipe_id: recipe.id,
        name: newBrewName(nameDraft, recipe.name),
        client_brew_id: brewId.current.id
      });
    }
  });

  function choose(recipe: NewBrewRecipeOption) {
    setSelected(recipe);
    setNameDraft(recipe.name);
    setFailure(null);
  }

  /** Closes this sheet first, or the builder would open behind it. */
  function openBuilder() {
    if (splitMode === "split") {
      openInSplitTabFromModal("/recipes", "/recipes/builder");
    } else {
      router.back();
      router.push("/recipes/builder");
    }
  }

  async function start() {
    if (!selected || inFlight.current) return;
    inFlight.current = true;
    setFailure(null);
    try {
      const brew = await create.mutateAsync(selected);
      void queryClient.invalidateQueries({ queryKey: ["brews", session?.id] });
      // Left while it was on its way: the brew is in the list.
      if (!navigation.isFocused()) return;
      const href = {
        pathname: "/brews/[id]",
        params: { id: brew.id }
      } as const;
      if (splitMode === "split") {
        openInSplitTabFromModal("/brews", href);
      } else {
        router.back();
        router.push(href);
      }
    } catch (error) {
      const failed = failureFor(error);
      setFailure(failed);
      // The server may have made the brew before the connection was lost.
      if (failed === "offline")
        void queryClient.invalidateQueries({ queryKey: ["brews", session?.id] });
    } finally {
      inFlight.current = false;
    }
  }

  if (selected) {
    const busy = create.isPending;
    const disabled = busy || !online;
    return (
      <KeyboardInsetView style={styles.keyboardInset}>
        <ScrollView
          onLayout={contentWidth.onLayout}
          contentContainerStyle={[styles.content, contentWidth.style]}
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
        >
          <Text accessibilityRole="header" style={styles.title}>
            {t("brews.newBrew.confirmTitle")}
          </Text>
          <Text style={styles.body}>
            {t("brews.newBrew.confirmHelp", { recipeName: selected.name })}
          </Text>
          <View style={styles.field}>
            <Text style={styles.label}>
              {t("mobileBrews.newBrew.nameLabel")}
            </Text>
            <TextField
              accessibilityLabel={t("mobileBrews.newBrew.nameLabel")}
              autoCorrect={false}
              clearButtonMode="while-editing"
              editable={!busy}
              onChangeText={setNameDraft}
              placeholder={t("brews.newBrew.namePlaceholder")}
              returnKeyType="done"
              value={nameDraft}
            />
            <Text style={styles.hint}>{t("mobileBrews.newBrew.nameHint")}</Text>
          </View>
          {!online ? (
            <Text accessibilityRole="alert" style={styles.notice}>
              {t("mobileBrews.newBrew.offline")}
            </Text>
          ) : null}
          {failure ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {t(`mobileBrews.newBrew.errors.${failure}`)}
            </Text>
          ) : null}
          <Button
            busy={busy}
            disabled={disabled}
            label={busy ? t("creating") : t("start")}
            onPress={() => void start()}
            primary
          />
          <Button
            disabled={busy}
            label={
              preset ? t("cancel") : t("mobileBrews.newBrew.chooseAnother")
            }
            onPress={() => {
              if (preset) {
                router.back();
                return;
              }
              setSelected(null);
              setFailure(null);
            }}
            plain
          />
        </ScrollView>
      </KeyboardInsetView>
    );
  }

  function renderEmpty() {
    if (recipesQuery.isPending) {
      return (
        <View style={styles.status}>
          <ActivityIndicator color={colors.accent} />
          <Text style={styles.body}>{t("mobileBrews.newBrew.loading")}</Text>
        </View>
      );
    }
    if (recipesQuery.isError) {
      return (
        <View accessibilityRole="alert" style={styles.status}>
          <Text style={styles.statusTitle}>
            {t("mobileBrews.newBrew.loadErrorTitle")}
          </Text>
          <Text style={styles.body}>
            {t(
              isConnectionError(recipesQuery.error)
                ? "mobileBrews.offlineBody"
                : "mobileBrews.errorBody"
            )}
          </Text>
          <Button
            label={t("mobileBrews.retry")}
            onPress={() => void recipesQuery.refetch()}
            primary
          />
        </View>
      );
    }
    if ((recipesQuery.data ?? []).length === 0) {
      return (
        <View style={styles.status}>
          <Text style={styles.statusTitle}>
            {t("mobileBrews.newBrew.noRecipesTitle")}
          </Text>
          <Text style={styles.body}>
            {t("mobileBrews.newBrew.noRecipesHint")}
          </Text>
          <Button
            label={t("recipeBuilder.homeHeading")}
            onPress={openBuilder}
            primary
          />
        </View>
      );
    }
    return (
      <View style={styles.status}>
        <Text style={styles.body}>{t("noResults")}</Text>
      </View>
    );
  }

  return (
    <FlatList
      onLayout={contentWidth.onLayout}
      contentContainerStyle={[
        styles.content,
        contentWidth.style,
        recipes.length === 0 && styles.grow
      ]}
      contentInsetAdjustmentBehavior="automatic"
      data={recipes}
      keyExtractor={(recipe) => String(recipe.id)}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      ListEmptyComponent={renderEmpty}
      ListHeaderComponent={
        <View style={styles.header}>
          <Text style={styles.body}>{t("brews.newBrew.help")}</Text>
          {!online ? (
            <Text accessibilityRole="alert" style={styles.notice}>
              {t("mobileBrews.newBrew.offline")}
            </Text>
          ) : null}
          {(recipesQuery.data ?? []).length > 0 ? (
            <TextField
              accessibilityLabel={t("mobileBrews.newBrew.search")}
              autoCapitalize="none"
              autoCorrect={false}
              clearButtonMode="while-editing"
              onChangeText={setSearch}
              placeholder={t("mobileBrews.newBrew.search")}
              returnKeyType="search"
              value={search}
            />
          ) : null}
        </View>
      }
      onRefresh={() => void recipesQuery.refetch()}
      refreshing={recipesQuery.isRefetching}
      renderItem={({ item }) => (
        <Pressable
          accessibilityHint={t("mobileBrews.newBrew.chooseHint")}
          accessibilityRole="button"
          onPress={() => choose(item)}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        >
          <Text style={styles.rowText}>{item.name}</Text>
          <Text importantForAccessibility="no" style={styles.chevron}>
            ›
          </Text>
        </Pressable>
      )}
      style={styles.screen}
    />
  );
}

function createStyles(colors: typeof colorThemes.light) {
  return StyleSheet.create({
    keyboardInset: { flex: 1 },
    screen: { backgroundColor: colors.background },
    content: { gap: spacing.sm, padding: spacing.xl },
    grow: { flexGrow: 1 },
    header: { gap: spacing.md, marginBottom: spacing.sm },
    title: {
      color: colors.text,
      fontSize: typography.size.title,
      fontWeight: typography.weight.bold
    },
    body: { color: colors.textMuted, fontSize: typography.size.body },
    field: { gap: spacing.sm, marginTop: spacing.md },
    label: {
      color: colors.text,
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold
    },
    hint: { color: colors.textMuted, fontSize: typography.size.caption },
    notice: {
      color: colors.text,
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.md,
      borderWidth: 1,
      fontSize: typography.size.body,
      padding: spacing.md
    },
    error: {
      color: colors.error,
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold
    },
    row: {
      alignItems: "center",
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.lg,
      borderWidth: 1,
      flexDirection: "row",
      gap: spacing.md,
      minHeight: 56,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md
    },
    rowText: {
      color: colors.text,
      flex: 1,
      fontSize: typography.size.action,
      fontWeight: typography.weight.bold
    },
    chevron: { color: colors.textMuted, fontSize: typography.size.title },
    pressed: { opacity: 0.7 },
    status: {
      alignItems: "center",
      flex: 1,
      gap: spacing.md,
      justifyContent: "center",
      paddingVertical: spacing.xxl
    },
    statusTitle: {
      color: colors.text,
      fontSize: typography.size.action,
      fontWeight: typography.weight.bold,
      textAlign: "center"
    }
  });
}
