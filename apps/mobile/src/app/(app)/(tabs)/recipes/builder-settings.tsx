import { router } from "expo-router";
import { Alert } from "react-native";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/button";
import { CalculatorScreen } from "@/components/calculator-ui";
import {
  LossSection,
  ScaleSection,
  UnitsSection
} from "@/recipes/builder-sections";
import { useRecipeBuilder } from "@/recipes/recipe-builder-provider";

/** The builder's units, losses and scaling, kept off the main steps. */
export default function RecipeBuilderSettingsScreen() {
  const { t } = useTranslation();
  const { target, reset } = useRecipeBuilder();

  const confirmReset = () =>
    Alert.alert(
      t("recipeBuilder.reset"),
      t("recipeBuilder.resetConfirmation"),
      [
        { text: t("cancel"), style: "cancel" },
        {
          text: t("reset"),
          style: "destructive",
          onPress: () => {
            reset();
            router.back();
          }
        }
      ]
    );

  return (
    <CalculatorScreen>
      <UnitsSection />
      <LossSection />
      <ScaleSection />
      {target.kind === "new" ? (
        <Button
          destructive
          label={t("recipeBuilder.reset")}
          onPress={confirmReset}
        />
      ) : null}
    </CalculatorScreen>
  );
}
