import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { CalculatorScreen } from "@/components/calculator-ui";
import { BuilderButton } from "@/recipes/builder-ui";
import { useRecipeBuilder, type RecipeDetails } from "@/recipes/recipe-builder-provider";
import { RecipeDetailsFields, RecipeSaveProblemText } from "@/recipes/recipe-details-fields";
import { useRecipeSave } from "@/recipes/use-recipe-save";

/**
 * Saves the builder's recipe as a new recipe: the web's "Save Recipe" dialog,
 * or "Save as New Recipe" (`copy`) while a saved recipe is being edited.
 */
export default function SaveRecipeScreen() {
  const { t } = useTranslation();
  const { copy } = useLocalSearchParams<{ copy?: string }>();
  const { ready, reset, stopEditing } = useRecipeBuilder();
  const { saveNew, saving, problem, clearProblem } = useRecipeSave();
  const [details, setDetails] = useState<RecipeDetails>({ name: "", private: false, notify: false });
  const isCopy = copy === "1";

  async function submit() {
    const recipeId = await saveNew(details);
    if (recipeId === null) return;
    // As on the web: a new recipe clears the builder, and a copy leaves the
    // edited recipe without saving its changes there.
    if (isCopy) stopEditing();
    else reset();
    router.back();
    router.replace({ pathname: "/recipes/[id]", params: { id: String(recipeId) } });
  }

  return (
    <CalculatorScreen>
      <RecipeDetailsFields
        details={details}
        disabled={saving}
        nameLabel={t(isCopy ? "changesForm.subtitle" : "recipeForm.subtitle")}
        onChange={(patch) => {
          clearProblem();
          setDetails((current) => ({ ...current, ...patch }));
        }}
      />
      <RecipeSaveProblemText problem={problem} />
      <BuilderButton
        disabled={!ready || saving}
        label={saving ? t("saving") : t("SUBMIT")}
        onPress={() => void submit()}
        primary
      />
    </CalculatorScreen>
  );
}
