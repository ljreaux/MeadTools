import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/button";
import { CalculatorScreen } from "@/components/calculator-ui";
import { FormFields } from "@/components/form-fields";
import { HeaderButton } from "@/components/header-button";
import { useStayWhileSaving } from "@/hooks/use-stay-while-saving";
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
  useStayWhileSaving(saving);
  const [savedId, setSavedId] = useState<number | null>(null);

  async function submit() {
    setAttempt((count) => count + 1);
    setSavedId(await saveNew(details, { advanced: draft?.advanced }));
  }

  // Runs once `saving` no longer holds the screen open.
  const finished = useRef(false);
  useEffect(() => {
    if (savedId === null || saving || finished.current) return;
    finished.current = true;
    // As on the web: a new recipe clears the builder, a copy leaves the
    // edited recipe without saving its changes there, and a saved draft is
    // removed from the device while the brewer's own draft stays.
    if (isCopy || draft) stopEditing();
    else reset();
    router.back();
    router.replace({
      pathname: "/recipes/[id]",
      params: { id: String(savedId) }
    });
  }, [draft, isCopy, reset, savedId, saving, stopEditing]);

  if (draftChoice) return <DraftChoice />;

  return (
    <CalculatorScreen>
      <Stack.Screen
        options={{
          headerLeft: () => (
            <HeaderButton
              disabled={saving}
              label={t("cancel")}
              onPress={() => router.back()}
            />
          )
        }}
      />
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
