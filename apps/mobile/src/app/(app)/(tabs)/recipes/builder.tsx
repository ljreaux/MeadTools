import { router, Stack, useNavigation } from "expo-router";
import { usePreventRemove } from "expo-router/react-navigation";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Pressable, Text } from "react-native";
import { useTranslation } from "react-i18next";

import { useCatalog } from "@/catalogs/use-catalog";
import { CalculatorScreen } from "@/components/calculator-ui";
import { useThemeColors } from "@/hooks/useThemeColors";
import {
  InitialDetailsSection,
  LossSection,
  ResultsSection,
  ScaleSection,
  UnitsSection
} from "@/recipes/builder-sections";
import { AdditivesSection, NotesSection, StabilizersSection } from "@/recipes/builder-extras";
import { NutrientsSection } from "@/recipes/builder-nutrients";
import { BuilderButton, BuilderHeading, BuilderText } from "@/recipes/builder-ui";
import { DraftRecipeCard } from "@/recipes/draft-recipe-card";
import { EditRecipeCard } from "@/recipes/edit-recipe-card";
import { IngredientCard } from "@/recipes/ingredient-card";
import { useRecipeBuilder } from "@/recipes/recipe-builder-provider";
import { recipeSaveFailureKey } from "@/recipes/recipe-save-failure";
import { useRecipeSave, type RecipeSaveProblem } from "@/recipes/use-recipe-save";

/** The web builder's limit on ingredient lines. */
const MAX_INGREDIENTS = 15;

export default function RecipeBuilderScreen() {
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const navigation = useNavigation();
  const { state, dispatch, ready, reset, target, stopEditing, isEditingNow, currentSession } = useRecipeBuilder();
  const recipeSave = useRecipeSave();
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const catalog = useCatalog("ingredients");
  const ingredients = catalog.data?.data ?? [];
  const editing = target.kind === "edit";
  const { saving } = recipeSave;

  // Closing the builder leaves the saved recipe for the new-recipe draft.
  // Changes not saved or discarded (the app closed the screen) stay on the
  // device for the next visit. Only the recipe or draft this screen opened
  // with closes, not one a link opened over it.
  useEffect(() => {
    const session = currentSession();
    return () => stopEditing({ keepChanges: true, session });
  }, [currentSession, stopEditing]);

  const problemMessage = (problem: RecipeSaveProblem) =>
    t(problem === "nameRequired" ? "nameRequired" : recipeSaveFailureKey(problem));

  /** Saves the edited recipe; a problem also shows as an alert, since the card may be scrolled away. */
  const saveChanges = async () => {
    const problem = await recipeSave.saveChanges();
    if (problem) Alert.alert(t("errorLabel"), problemMessage(problem));
    else setSavedAt(Date.now());
    return problem === null;
  };

  // Leaving a saved recipe with unsaved changes asks first, like the web's
  // unsaved-changes banner.
  usePreventRemove(editing && state.isDirty, ({ data }) => {
    // Already left by a save as a new recipe.
    if (!isEditingNow()) {
      navigation.dispatch(data.action);
      return;
    }
    Alert.alert(t("changesBanner.title"), t("mobileRecipes.save.leaveBody"), [
      { text: t("mobileRecipes.save.keepEditing"), style: "cancel" },
      {
        text: t("mobileRecipes.save.discard"),
        style: "destructive",
        onPress: () => {
          stopEditing();
          navigation.dispatch(data.action);
        }
      },
      {
        text: t("changesForm.submit"),
        onPress: () =>
          void saveChanges().then((saved) => {
            if (saved) navigation.dispatch(data.action);
          })
      }
    ]);
  });

  const confirmReset = () =>
    Alert.alert(t("recipeBuilder.reset"), t("recipeBuilder.resetConfirmation"), [
      { text: t("cancel"), style: "cancel" },
      { text: t("reset"), style: "destructive", onPress: reset }
    ]);

  return (
    <>
      <Stack.Screen
        options={{
          title: t(editing ? "mobileRecipes.editRecipe" : target.kind === "draft" ? "draftHandoff.title" : "recipeBuilder.homeHeading"),
          headerRight: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !ready || saving }}
              disabled={!ready || saving}
              hitSlop={8}
              onPress={() =>
                editing
                  ? void saveChanges()
                  : router.push(target.kind === "draft" ? { pathname: "/recipes/save", params: { draft: "1" } } : "/recipes/save")
              }
              style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 8, opacity: !ready || saving ? 0.5 : 1 }}
            >
              <Text style={{ color: colors.text, fontSize: 17 }}>{saving ? t("saving") : t("save")}</Text>
            </Pressable>
          )
        }}
      />
      {ready ? (
        <CalculatorScreen>
          {editing ? (
            <EditRecipeCard
              justSaved={savedAt !== null && !state.isDirty}
              onSave={() => void saveChanges()}
              recipeSave={recipeSave}
            />
          ) : null}
          {target.kind === "draft" ? <DraftRecipeCard /> : null}
          <UnitsSection />
          <InitialDetailsSection />
          <BuilderHeading>{t("recipeBuilder.labels.ingredients")}</BuilderHeading>
          <BuilderText kind="muted">{t("mobileRecipes.builder.ingredientHint")}</BuilderText>
          {catalog.isError ? <BuilderText kind="muted">{t("mobileRecipes.builder.catalogUnavailable")}</BuilderText> : null}
          {state.ingredients.length === 0 ? (
            <BuilderText kind="muted">{t("mobileRecipes.builder.emptyIngredients")}</BuilderText>
          ) : null}
          {state.ingredients.map((line, index) => (
            <IngredientCard
              catalog={ingredients}
              count={state.ingredients.length}
              index={index}
              key={line.lineId}
              line={line}
              unitDefaults={state.unitDefaults}
            />
          ))}
          <BuilderButton
            disabled={state.ingredients.length >= MAX_INGREDIENTS}
            label={t("recipeBuilder.addNew")}
            onPress={() => dispatch({ type: "ingredient/add" })}
          />
          <LossSection />
          <ResultsSection />
          <ScaleSection />
          <NutrientsSection />
          <StabilizersSection />
          <AdditivesSection />
          <NotesSection />
          {target.kind === "new" ? (
            <BuilderButton destructive label={t("recipeBuilder.reset")} onPress={confirmReset} />
          ) : null}
        </CalculatorScreen>
      ) : (
        <ActivityIndicator accessibilityLabel={t("mobileRecipes.builder.loading")} style={{ flex: 1 }} />
      )}
    </>
  );
}
