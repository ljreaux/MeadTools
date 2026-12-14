import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { syncNutrientAutoFields, type NutrientAction } from "@meadtools/core/nutrients";

import { CalculatorSection } from "@/components/calculator-ui";
import {
  BatchFields,
  GoFermFields,
  GoFermResult,
  NutrientAmounts,
  NutrientSelectionFields,
  NutrientSettingsFields,
  YanResult,
  YeastFields
} from "@/components/nutrient-sections";
import { nextNutrientData } from "@/tools/nutrient-edit";
import { useNutrientCalculatorFor } from "@/tools/use-nutrient-calculator";

import { BuilderButton } from "./builder-ui";
import { useRecipeBuilder } from "./recipe-builder-provider";

/**
 * The nutrient calculator on the recipe's own nutrient data, like the web
 * builder's controlled NutrientProvider: volume and SG follow the recipe, and
 * each edit applies to the latest recipe state.
 */
export function useRecipeNutrients() {
  const { view, dispatch } = useRecipeBuilder();
  return useNutrientCalculatorFor(view.derived.nutrientValueForRecipe, (action: NutrientAction) =>
    dispatch({ type: "updateNutrients", update: (current) => nextNutrientData(current, action) })
  );
}

/**
 * Recipe changes move the volume and SG, so this keeps the nutrients'
 * automatic fields (max g/L, the YAN split and the yeast amount) current,
 * silently, as the web does. The builder runs it on every step, so a recipe
 * saved before the nutrients step is opened stores the same values.
 */
export function useNutrientAutoSync() {
  const { view, dispatch } = useRecipeBuilder();
  const data = view.derived.nutrientValueForRecipe;
  const needsSync = syncNutrientAutoFields(data) !== data;
  useEffect(() => {
    if (needsSync) dispatch({ type: "updateNutrients", update: syncNutrientAutoFields, silent: true });
  }, [needsSync, data, dispatch]);
}

/**
 * The nutrient step. With `showResults` off (the two-column builder) its
 * results move to the results column as `NutrientResultsSection`.
 */
export function NutrientsSection({ showResults = true }: { showResults?: boolean }) {
  const { t } = useTranslation();
  const calc = useRecipeNutrients();
  const [showSettings, setShowSettings] = useState(false);

  return (
    <>
      <CalculatorSection title={t("batchDetails")} />
      <BatchFields calc={calc} embedded />
      <CalculatorSection title={t("yeastDetails")} />
      <YeastFields calc={calc} />
      <CalculatorSection title={t("selectNutes")} />
      <NutrientSelectionFields calc={calc} />
      {/* Rarely needed and discouraged, so it sits behind a button, like the calculator's link. */}
      <BuilderButton
        expanded={showSettings}
        label={t("other.settingsTitle")}
        onPress={() => setShowSettings((value) => !value)}
      />
      {showSettings ? <NutrientSettingsFields calc={calc} /> : null}
      <CalculatorSection title={t("gfDetails")} />
      <GoFermFields calc={calc} />
      {showResults ? <NutrientResults calc={calc} /> : null}
    </>
  );
}

/**
 * Target and remaining YAN, nutrient amounts and Go-Ferm, for the results
 * column. Like the recipe results, they wait for a volume and fermentable
 * sugar; until then the nutrient step's own inputs are all there is.
 */
export function NutrientResultsSection() {
  const { view } = useRecipeBuilder();
  const calc = useRecipeNutrients();
  if (view.derived.totalVolume <= 0 || view.derived.ogPrimary <= 1) return null;
  return <NutrientResults calc={calc} />;
}

function NutrientResults({ calc }: { calc: ReturnType<typeof useRecipeNutrients> }) {
  const { t } = useTranslation();
  return (
    <>
      <CalculatorSection title={t("nuteResults.label")} />
      <YanResult calc={calc} />
      <NutrientAmounts calc={calc} />
      <GoFermResult calc={calc} />
    </>
  );
}
