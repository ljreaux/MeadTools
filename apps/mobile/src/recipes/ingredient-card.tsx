import { Switch } from "react-native";
import { useTranslation } from "react-i18next";

import type { IngredientCatalogItem, IngredientLine, RecipeUnitDefaults } from "@meadtools/recipe-builder";

import { CalculatorField, Chips, DecimalInput } from "@/components/calculator-ui";
import { catalogLabelKey } from "@/tools/calculator-input";

import { BuilderButton, BuilderCard, BuilderColumns } from "./builder-ui";
import { CatalogNameField } from "./catalog-name-field";
import { LineActions } from "./line-actions";
import { moveItem } from "./move-item";
import { LINE_VOLUME_UNITS, LINE_WEIGHT_UNITS } from "./recipe-builder-units";
import { useRecipeBuilder } from "./recipe-builder-provider";

export function IngredientCard({
  line,
  index,
  count,
  catalog,
  unitDefaults
}: {
  line: IngredientLine;
  index: number;
  count: number;
  catalog: readonly IngredientCatalogItem[];
  unitDefaults: RecipeUnitDefaults;
}) {
  const { t } = useTranslation();
  const { state, dispatch } = useRecipeBuilder();
  const { lineId } = line;
  const label = (unit: string) => t(`units.${unit}`, { defaultValue: unit });
  const displayName = line.ref.kind === "catalog"
    ? t(catalogLabelKey(line.name), { defaultValue: line.name })
    : line.name;
  const title = displayName || t("mobileRecipes.unnamedIngredient");

  return (
    <BuilderCard>
      <CatalogNameField
        catalog={catalog}
        customHint={t("mobileRecipes.builder.customIngredient")}
        label={t("ingredient")}
        name={displayName}
        onChangeName={(name) => dispatch({ type: "ingredient/setName", lineId, name })}
        onSelect={(item) => dispatch({ type: "ingredient/selectCatalog", lineId, item })}
        placeholder={t("mobileRecipes.builder.ingredientSearch")}
      />
      <BuilderColumns>
        <CalculatorField label={t("BRIX")}>
          <DecimalInput
            compact
            label={`${title}, ${t("BRIX")}`}
            onChangeText={(brix) => dispatch({ type: "ingredient/setBrix", lineId, brix })}
            value={line.brix}
          />
        </CalculatorField>
        <CalculatorField label={t("recipeBuilder.labels.secondary")}>
          <Switch
            accessibilityLabel={`${title}, ${t("recipeBuilder.labels.secondary")}`}
            onValueChange={(secondary) => dispatch({ type: "ingredient/setSecondary", lineId, secondary })}
            style={{ alignSelf: "flex-start", minHeight: 44 }}
            value={line.secondary}
          />
        </CalculatorField>
      </BuilderColumns>
      <BuilderColumns>
        <CalculatorField label={t("recipeBuilder.labels.weight")}>
          <DecimalInput
            compact
            label={`${title}, ${t("recipeBuilder.labels.weight")}, ${label(line.amounts.weight.unit)}`}
            onChangeText={(value) => dispatch({ type: "ingredient/setWeightValue", lineId, value })}
            value={line.amounts.weight.value}
          />
          <Chips
            compact
            label={t("mobileRecipes.builder.weightUnit")}
            onChange={(unit) => dispatch({ type: "ingredient/setWeightUnit", lineId, unit })}
            optionLabel={label}
            options={LINE_WEIGHT_UNITS}
            value={line.amounts.weight.unit}
          />
        </CalculatorField>
        <CalculatorField label={t("recipeBuilder.labels.volume")}>
          <DecimalInput
            compact
            label={`${title}, ${t("recipeBuilder.labels.volume")}, ${label(line.amounts.volume.unit)}`}
            onChangeText={(value) => dispatch({ type: "ingredient/setVolumeValue", lineId, value })}
            value={line.amounts.volume.value}
          />
          <Chips
            compact
            label={t("mobileRecipes.builder.volumeUnit")}
            onChange={(unit) => dispatch({ type: "ingredient/setVolumeUnit", lineId, unit })}
            optionLabel={label}
            options={LINE_VOLUME_UNITS}
            value={line.amounts.volume.unit}
          />
        </CalculatorField>
      </BuilderColumns>
      <BuilderButton
        label={t(line.secondary ? "toNextTotalVolume" : "toNextBatchVolume", {
          volumeUnit: label(unitDefaults.volume)
        })}
        onPress={() => dispatch({ type: "ingredient/fillToNext", lineId })}
      />
      <LineActions
        count={count}
        index={index}
        name={title}
        onMove={(offset) =>
          dispatch({ type: "ingredient/reorder", ingredients: moveItem(state.ingredients, index, offset) })
        }
        onRemove={() => dispatch({ type: "ingredient/remove", lineId })}
      />
    </BuilderCard>
  );
}
