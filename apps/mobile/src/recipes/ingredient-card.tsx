import { useState } from "react";
import { Switch } from "react-native";
import { useTranslation } from "react-i18next";

import type { IngredientCatalogItem, IngredientLine, RecipeUnitDefaults } from "@meadtools/recipe-builder";

import { CalculatorField, Chips, DecimalInput } from "@/components/calculator-ui";
import { catalogLabelKey } from "@/tools/calculator-input";

import { BuilderButton, BuilderCard, BuilderColumns, BuilderInput, BuilderRow, BuilderText } from "./builder-ui";
import { LINE_VOLUME_UNITS, LINE_WEIGHT_UNITS } from "./recipe-builder-units";
import { useRecipeBuilder } from "./recipe-builder-provider";

/** How many catalog matches show under the name while typing. */
const MAX_MATCHES = 6;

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

  const move = (offset: -1 | 1) => {
    const next = [...state.ingredients];
    const [moved] = next.splice(index, 1);
    next.splice(index + offset, 0, moved!);
    dispatch({ type: "ingredient/reorder", ingredients: next });
  };

  return (
    <BuilderCard>
      <IngredientNameField
        catalog={catalog}
        name={displayName}
        onChangeName={(name) => dispatch({ type: "ingredient/setName", lineId, name })}
        onSelect={(item) => dispatch({ type: "ingredient/selectCatalog", lineId, item })}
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
      <BuilderRow>
        <BuilderButton
          accessibilityLabel={t("mobileRecipes.builder.moveUpNamed", { name: title })}
          disabled={index === 0}
          grow
          label={t("mobileRecipes.builder.moveUp")}
          onPress={() => move(-1)}
        />
        <BuilderButton
          accessibilityLabel={t("mobileRecipes.builder.moveDownNamed", { name: title })}
          disabled={index === count - 1}
          grow
          label={t("mobileRecipes.builder.moveDown")}
          onPress={() => move(1)}
        />
        <BuilderButton
          accessibilityLabel={t("mobileRecipes.builder.removeNamed", { name: title })}
          destructive
          grow
          label={t("mobileRecipes.builder.remove")}
          onPress={() => dispatch({ type: "ingredient/remove", lineId })}
        />
      </BuilderRow>
    </BuilderCard>
  );
}

/**
 * The ingredient name with catalog matches under it, like the web's searchable
 * input: picking a match fills in its Brix and category; any other name is kept
 * as a custom ingredient.
 */
function IngredientNameField({
  name,
  catalog,
  onChangeName,
  onSelect
}: {
  name: string;
  catalog: readonly IngredientCatalogItem[];
  onChangeName: (name: string) => void;
  onSelect: (item: IngredientCatalogItem) => void;
}) {
  const { t, i18n } = useTranslation();
  const [searching, setSearching] = useState(false);
  const label = (item: IngredientCatalogItem) => t(catalogLabelKey(item.name), { defaultValue: item.name });
  const query = name.trim().toLocaleLowerCase(i18n.language);
  const matches = searching && query
    ? catalog
        .filter((item) => {
          const shown = label(item).toLocaleLowerCase(i18n.language);
          return shown.includes(query) || item.name.toLocaleLowerCase(i18n.language).includes(query);
        })
        .slice(0, MAX_MATCHES)
    : [];

  return (
    <CalculatorField label={t("ingredient")}>
      <BuilderInput
        accessibilityLabel={t("ingredient")}
        autoCorrect={false}
        onBlur={() => setSearching(false)}
        onChangeText={(text) => {
          setSearching(true);
          onChangeName(text);
        }}
        placeholder={t("mobileRecipes.builder.ingredientSearch")}
        value={name}
      />
      {matches.map((item) => (
        <BuilderButton
          key={item.id}
          label={label(item)}
          onPress={() => {
            setSearching(false);
            onSelect(item);
          }}
        />
      ))}
      {searching && query && matches.length === 0 && catalog.length > 0 ? (
        <BuilderText kind="muted">{t("mobileRecipes.builder.customIngredient")}</BuilderText>
      ) : null}
    </CalculatorField>
  );
}
