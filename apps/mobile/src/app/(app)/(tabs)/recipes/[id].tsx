import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState, type ReactNode } from "react";
import { ScrollView, Text, View } from "react-native";
import { useTranslation } from "react-i18next";

import { MeadToolsApiError, type RecipeSource } from "@meadtools/api-client";
import {
  calculateRecipeDerivedState,
  type RecipeDerivedState
} from "@meadtools/core/derived";
import { parseNumber } from "@meadtools/core/numeric";
import { spacing } from "@meadtools/design-tokens";
import type { RecipeBuilderData } from "@meadtools/recipe-builder";
import { recipeDataV2Schema, type RecipeDataV2 } from "@meadtools/schemas";

import { Button } from "@/components/button";
import { SignInCard } from "@/account/account-required";
import { RatingMugs } from "@/components/rating-mugs";
import { PublicRecipeCosts, RecipeCosts } from "@/components/recipe-costs";
import { RecipeCover } from "@/components/recipe-cover";
import { RecipePdfActions } from "@/components/recipe-pdf-actions";
import { RecipePlan } from "@/components/recipe-plan";
import {
  RecipeLoadStatus,
  RecipeRow,
  RecipeSection,
  RecipeStatGrid,
  useRecipeStyles
} from "@/components/recipe-view";
import { useApiClient, useSession } from "@/providers/app-providers";
import { PublicRecipeBrews } from "@/recipes/public-recipe-brews";
import { publicRecipeAuthor } from "@/recipes/public-recipes";
import { RateRecipe } from "@/recipes/rate-recipe";
import { RecipeComments } from "@/recipes/recipe-comments-section";
import { useRecipeBuilder } from "@/recipes/recipe-builder-provider";
import { copiedRecipeDraft, recipeCopyKey } from "@/recipes/recipe-copy";
import { summarizeDerivedRecipe } from "@meadtools/recipe-workflows/recipe-summary";
import { KeyboardInsetView } from "@/layout/keyboard-inset";
import { useScrollContentWidth } from "@/layout/use-content-width";
import {
  catalogLabelKey,
  formatCalculatorResult,
  localizeDecimalText
} from "@/tools/calculator-input";
import { numberFormat } from "@/number-format";

export default function RecipeDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { styles } = useRecipeStyles();
  const contentWidth = useScrollContentWidth("readable", spacing.lg);
  const apiClient = useApiClient();
  const { session } = useSession();
  const recipeId =
    typeof id === "string" && /^\d+$/.test(id) ? Number(id) : NaN;
  const validId = Number.isSafeInteger(recipeId) && recipeId > 0;
  const recipe = useQuery({
    queryKey: ["recipe", session?.id, recipeId],
    queryFn: () => apiClient.getRecipe(recipeId),
    enabled: validId
  });
  const ownedRecipe =
    !recipe.isError && session && recipe.data?.user_id === session.id
      ? recipe.data
      : null;
  // Another brewer's recipe opens read-only, as on the web's public page.
  const publicRecipe =
    !recipe.isError && recipe.data && !ownedRecipe && !recipe.data.private
      ? recipe.data
      : null;

  return (
    <KeyboardInsetView style={styles.screen}>
      <ScrollView
        // The comment boxes stay above the keyboard.
        automaticallyAdjustKeyboardInsets
        onLayout={contentWidth.onLayout}
        contentContainerStyle={[styles.content, contentWidth.style]}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        style={styles.screen}
      >
        {ownedRecipe ? (
          <>
            <View style={{ gap: spacing.sm }}>
              <Text accessibilityRole="header" style={styles.title}>
                {ownedRecipe.name.trim() || t("untitledRecipe")}
              </Text>
              <Text
                style={[styles.pill, ownedRecipe.private && styles.pillPrivate]}
              >
                {t(
                  ownedRecipe.private
                    ? "brews.visibility.private"
                    : "brews.visibility.public"
                )}
              </Text>
              {/* As on the web's owner page: the average, but owners don't rate their own recipes. */}
              <RatingMugs
                average={ownedRecipe.averageRating ?? 0}
                count={ownedRecipe.ratings.length}
                size={20}
              />
            </View>
            {ownedRecipe.cover_image_id !== null ? (
              <RecipeCover
                key={`${ownedRecipe.id}:${ownedRecipe.cover_image_id ?? ""}`}
                recipeId={ownedRecipe.id}
                coverId={ownedRecipe.cover_image_id}
              />
            ) : null}
            <RecipeContents
              storedData={ownedRecipe.dataV2}
              recipeId={ownedRecipe.id}
              view={{
                kind: "owned",
                details: {
                  name: ownedRecipe.name,
                  private: ownedRecipe.private,
                  notify: ownedRecipe.activityEmailsEnabled
                }
              }}
            />
          </>
        ) : publicRecipe ? (
          <PublicRecipeDetails recipe={publicRecipe} />
        ) : (
          <>
            <RecipeLoadStatus
              loading={validId && recipe.isPending}
              error={recipe.error}
              message={t(
                recipe.isError
                  ? "mobileRecipes.detailError"
                  : "mobileCommunity.unavailable"
              )}
              // The recipe may be another brewer's private recipe, not only a deleted one.
              unavailableMessage={t("mobileCommunity.unavailable")}
              retry={() => void recipe.refetch()}
            />
            {/* Or the brewer's own private recipe, opened from a link. */}
            {!session &&
            recipe.error instanceof MeadToolsApiError &&
            recipe.error.status === 403 ? (
              <SignInCard area="recipes" />
            ) : null}
          </>
        )}
      </ScrollView>
    </KeyboardInsetView>
  );
}

/**
 * Another brewer's public recipe: who shared it, its ratings and cover, then
 * the same recipe sections as an owned recipe, read-only.
 */
function PublicRecipeDetails({ recipe }: { recipe: RecipeSource }) {
  const { t } = useTranslation();
  const { styles } = useRecipeStyles();
  const author = publicRecipeAuthor(recipe);
  const name = recipe.name.trim() || t("untitledRecipe");

  return (
    <>
      <View style={{ gap: spacing.sm }}>
        <Text accessibilityRole="header" style={styles.title}>
          {name}
        </Text>
        <Text style={styles.caption}>
          {t("byUser", {
            public_username: author ?? t("mobileCommunity.anonymous")
          })}
        </Text>
        <RatingMugs
          average={recipe.averageRating ?? 0}
          count={recipe.ratings.length}
          size={20}
        />
      </View>
      {recipe.cover_image_id ? (
        <RecipeCover
          key={`${recipe.id}:${recipe.cover_image_id}`}
          recipeId={recipe.id}
          coverId={recipe.cover_image_id}
          publicView
        />
      ) : null}
      <RecipeContents
        storedData={recipe.dataV2}
        recipeId={recipe.id}
        view={{ kind: "public", name: recipe.name, author }}
        rating={<RateRecipe recipe={recipe} />}
      />
    </>
  );
}

type RecipeContentsView =
  | {
      kind: "owned";
      details: { name: string; private: boolean; notify: boolean };
    }
  | { kind: "public"; name: string; author: string | null };

function RecipeContents({
  storedData,
  recipeId,
  view,
  rating
}: {
  storedData: unknown;
  recipeId: number;
  view: RecipeContentsView;
  /** The rating form for another brewer's recipe, shown after the recipe itself. */
  rating?: ReactNode;
}) {
  const { t } = useTranslation();
  const { styles } = useRecipeStyles();
  const { startEditing, openDraft } = useRecipeBuilder();
  const [opening, setOpening] = useState(false);
  const parsed = recipeDataV2Schema.safeParse(storedData);
  if (!parsed.success) {
    return (
      <>
        <Text style={styles.body}>
          {t(
            storedData === null
              ? "legacyRecipeMessage"
              : "mobileRecipes.detailError"
          )}
        </Text>
        {rating}
      </>
    );
  }

  const data = parsed.data;
  const derived = calculateRecipeDerivedState(data);

  const createBrew = (recipeName: string) =>
    router.push({
      pathname: "/new-brew",
      params: { recipeId: String(recipeId), recipeName }
    });

  async function openInBuilder() {
    setOpening(true);
    try {
      if (view.kind === "owned") {
        // The builder edits the recipe as the contract reads it, like the web.
        await startEditing({
          id: recipeId,
          data: data as RecipeBuilderData,
          ...view.details
        });
      } else {
        // An unsaved copy to save to the account, like the web's Save a copy.
        await openDraft(recipeCopyKey(recipeId), async () =>
          copiedRecipeDraft({
            id: recipeId,
            name: view.name,
            data,
            author: view.author
          })
        );
      }
      router.push("/recipes/builder");
    } finally {
      setOpening(false);
    }
  }

  return (
    <>
      {view.kind === "owned" ? (
        <>
          <Button
            disabled={opening}
            label={t("mobileRecipes.editRecipe")}
            onPress={() => void openInBuilder()}
            primary
          />
          <Button
            label={t("brews.create.action")}
            onPress={() => createBrew(view.details.name)}
          />
          <RecipePdfActions recipeId={recipeId} />
        </>
      ) : (
        <>
          <Button
            disabled={opening}
            label={t("saveCopy")}
            onPress={() => void openInBuilder()}
            primary
          />
          <Button
            label={t("brews.create.action")}
            onPress={() => createBrew(view.name)}
          />
        </>
      )}
      <RecipeTargets data={data} derived={derived} />
      <RecipeListSection
        title={t("PDF.primary")}
        ingredients={data.ingredients.filter((line) => !line.secondary)}
      />
      <RecipeListSection
        title={t("PDF.secondary")}
        ingredients={data.ingredients.filter((line) => line.secondary)}
      />
      <RecipePlan data={data} recipe={derived} />
      {view.kind === "owned" ? (
        <RecipeCosts recipeId={recipeId} />
      ) : (
        <PublicRecipeCosts recipeId={recipeId} />
      )}
      {/* Brews shared from this recipe and its comments, as on the web; a private recipe has neither. */}
      {view.kind === "public" || !view.details.private ? (
        <>
          <PublicRecipeBrews recipeId={recipeId} />
          {rating}
          <RecipeComments recipeId={recipeId} />
        </>
      ) : null}
    </>
  );
}

function RecipeTargets({
  data,
  derived
}: {
  data: RecipeDataV2;
  derived: RecipeDerivedState;
}) {
  const { t, i18n } = useTranslation();
  const summary = summarizeDerivedRecipe(data, derived);
  const gravity = (value: number | null) =>
    value === null
      ? null
      : formatCalculatorResult(i18n.language, value, 3, true);
  const unit = t(`units.${summary.volumeUnit}`, {
    defaultValue: summary.volumeUnit
  });

  return (
    <RecipeSection title={t("mobileRecipes.targets")}>
      <RecipeStatGrid
        unavailable={t("mobileRecipes.estimateUnavailable")}
        stats={[
          {
            key: "og",
            label: t("mobileRecipes.estimatedOg"),
            value: gravity(summary.og)
          },
          {
            key: "fg",
            label: t("mobileRecipes.fermentationFg"),
            value: gravity(summary.fg)
          },
          {
            key: "abv",
            label: t("mobileRecipes.estimatedAbv"),
            value:
              summary.abv === null
                ? null
                : numberFormat(i18n.language, {
                    style: "percent",
                    maximumFractionDigits: 2
                  }).format(summary.abv / 100)
          },
          {
            key: "finished",
            label: t("mobileRecipes.finishedGravity"),
            value: gravity(summary.finishedGravity)
          },
          {
            key: "volume",
            label: t("mobileRecipes.bottlingVolume"),
            value:
              summary.bottlingVolume === null
                ? null
                : `${formatCalculatorResult(i18n.language, summary.bottlingVolume, 3)} ${unit}`
          }
        ]}
      />
    </RecipeSection>
  );
}

function RecipeListSection({
  title,
  ingredients
}: {
  title: string;
  ingredients: RecipeDataV2["ingredients"];
}) {
  const { t, i18n } = useTranslation();
  if (ingredients.length === 0) return null;
  // Converted amounts can be stored as 0.1171875; round like the PDF does.
  const formatAmount = (value: string) => {
    const amount = parseNumber(value);
    return Number.isFinite(amount)
      ? formatCalculatorResult(i18n.language, amount, 3)
      : localizeDecimalText(i18n.language, value);
  };

  return (
    <RecipeSection title={title} count={ingredients.length}>
      <View>
        {ingredients.map((ingredient, index) => {
          const { unit, value } = ingredient.amounts[ingredient.amounts.basis];
          const name =
            ingredient.ref.kind === "catalog"
              ? t(catalogLabelKey(ingredient.name), {
                  defaultValue: ingredient.name
                })
              : ingredient.name;
          return (
            <RecipeRow
              key={ingredient.lineId}
              first={index === 0}
              label={name || t("mobileRecipes.unnamedIngredient")}
              value={
                value.trim()
                  ? `${formatAmount(value)} ${t(`units.${unit}`, { defaultValue: unit })}`
                  : null
              }
            />
          );
        })}
      </View>
    </RecipeSection>
  );
}
