import { Stack } from "expo-router";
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
import { IngredientCard } from "@/recipes/ingredient-card";
import { useRecipeBuilder } from "@/recipes/recipe-builder-provider";

/** The web builder's limit on ingredient lines. */
const MAX_INGREDIENTS = 15;

export default function RecipeBuilderScreen() {
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const { state, dispatch, ready, reset } = useRecipeBuilder();
  const catalog = useCatalog("ingredients");
  const ingredients = catalog.data?.data ?? [];

  const confirmReset = () =>
    Alert.alert(t("recipeBuilder.reset"), t("recipeBuilder.resetConfirmation"), [
      { text: t("cancel"), style: "cancel" },
      { text: t("reset"), style: "destructive", onPress: reset }
    ]);

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable accessibilityRole="button" disabled={!ready} hitSlop={8} onPress={confirmReset} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 8 }}>
              <Text style={{ color: colors.error, fontSize: 17 }}>{t("reset")}</Text>
            </Pressable>
          )
        }}
      />
      {ready ? (
        <CalculatorScreen>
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
        </CalculatorScreen>
      ) : (
        <ActivityIndicator accessibilityLabel={t("mobileRecipes.builder.loading")} style={{ flex: 1 }} />
      )}
    </>
  );
}
