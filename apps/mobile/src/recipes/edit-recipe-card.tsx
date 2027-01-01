import { router } from "expo-router";
import { Alert } from "react-native";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/button";
import { BuilderCard, BuilderHeading, BuilderText } from "./builder-ui";
import { useRecipeBuilder } from "./recipe-builder-provider";
import {
  RecipeDetailsFields,
  RecipeSaveProblemText
} from "./recipe-details-fields";
import type { useRecipeSave } from "./use-recipe-save";

/**
 * The saved recipe's details and save actions at the top of the builder,
 * like the web recipe page's header, "Save Changes" and "Save as New Recipe".
 */
export function EditRecipeCard({
  recipeSave,
  justSaved,
  onSave
}: {
  recipeSave: ReturnType<typeof useRecipeSave>;
  /** True after a save, until the next change. */
  justSaved: boolean;
  onSave: () => void;
}) {
  const { t } = useTranslation();
  const { state, target, setDetails, discardChanges } = useRecipeBuilder();
  if (target.kind !== "edit") return null;
  const { saving, problem, clearProblem } = recipeSave;

  const confirmDiscard = () =>
    Alert.alert(
      t("mobileRecipes.save.discardTitle"),
      t("mobileRecipes.save.discardBody"),
      [
        { text: t("mobileRecipes.save.keepEditing"), style: "cancel" },
        {
          text: t("mobileRecipes.save.discard"),
          style: "destructive",
          onPress: () => {
            clearProblem();
            discardChanges();
          }
        }
      ]
    );

  return (
    <BuilderCard>
      <BuilderHeading>{t("mobileRecipes.save.detailsHeading")}</BuilderHeading>
      {target.restored ? (
        <BuilderText kind="muted">
          {t("mobileRecipes.save.restored")}
        </BuilderText>
      ) : null}
      <RecipeDetailsFields
        details={target.details}
        disabled={saving}
        problem={problem}
        nameLabel={t("changesForm.subtitle")}
        onChange={(patch) => {
          clearProblem();
          setDetails(patch);
        }}
      />
      {state.isDirty ? (
        <BuilderText kind="muted">{t("changesBanner.description")}</BuilderText>
      ) : justSaved ? (
        <BuilderText kind="muted">{t("recipeUpdate")}</BuilderText>
      ) : null}
      <RecipeSaveProblemText problem={problem} />
      <Button
        disabled={!state.isDirty || saving}
        label={saving ? t("saving") : t("changesForm.submit")}
        onPress={onSave}
        primary
      />
      <Button
        disabled={saving}
        label={t("changesForm.saveAs")}
        onPress={() =>
          router.push({ pathname: "/recipes/save", params: { copy: "1" } })
        }
      />
      {state.isDirty ? (
        <Button
          destructive
          disabled={saving}
          label={t("mobileRecipes.save.discard")}
          onPress={confirmDiscard}
        />
      ) : null}
    </BuilderCard>
  );
}
