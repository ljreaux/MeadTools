import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/button";
import { CalculatorScreen } from "@/components/calculator-ui";
import { FormFields } from "@/components/form-fields";
import { DraftChoice } from "@/recipes/draft-choice";
import {
  useRecipeBuilder,
  type RecipeDetails
} from "@/recipes/recipe-builder-provider";
import {
  RecipeDetailsFields,
  RecipeSaveProblemText
} from "@/recipes/recipe-details-fields";
import { useRecipeSave } from "@/recipes/use-recipe-save";

/**
 * Saves the builder's recipe as a new recipe: the web's "Save Recipe" dialog
 * (also for an opened chat or MCP draft), or "Save as New Recipe" (`copy`)
 * while a saved recipe is being edited.
 */
export default function SaveRecipeScreen() {
  const { t } = useTranslation();
  const { copy } = useLocalSearchParams<{ copy?: string }>();
  const { draftChoice, ready, reset, stopEditing, target } = useRecipeBuilder();
  const { saveNew, saving, problem, clearProblem } = useRecipeSave();
  const draft = target.kind === "draft" ? target.details : null;
  // A chat or MCP draft starts with its own name, as on the web.
  const [details, setDetails] = useState<RecipeDetails>({
    name: draft?.name ?? "",
    private: false,
    notify: false
  });
  const [attempt, setAttempt] = useState(0);
  const isCopy = copy === "1";

  async function submit() {
    setAttempt((count) => count + 1);
    const recipeId = await saveNew(details, { advanced: draft?.advanced });
    if (recipeId === null) return;
    // As on the web: a new recipe clears the builder, a copy leaves the
    // edited recipe without saving its changes there, and a saved draft is
    // removed from the device while the brewer's own draft stays.
    if (isCopy || draft) stopEditing();
    else reset();
    router.back();
    router.replace({
      pathname: "/recipes/[id]",
      params: { id: String(recipeId) }
    });
  }

  if (draftChoice) return <DraftChoice />;

  return (
    <CalculatorScreen>
      <FormFields attempt={attempt}>
        <RecipeDetailsFields
          details={details}
          disabled={saving}
          problem={problem}
          nameLabel={t("mobileRecipes.save.name")}
          onChange={(patch) => {
            clearProblem();
            setDetails((current) => ({ ...current, ...patch }));
          }}
        />
      </FormFields>
      <RecipeSaveProblemText problem={problem} />
      <Button
        disabled={!ready || saving}
        label={
          saving
            ? t("saving")
            : t(isCopy ? "changesForm.saveAs" : "recipeForm.submit")
        }
        onPress={() => void submit()}
        primary
      />
    </CalculatorScreen>
  );
}
