import { Switch } from "react-native";
import { useTranslation } from "react-i18next";

import { parseNumber } from "@meadtools/core/numeric";
import type {
  IngredientCatalogItem,
  IngredientLine,
  RecipeUnitDefaults
} from "@meadtools/recipe-builder";

import { Button } from "@/components/button";
import { CalculatorField, DecimalInput } from "@/components/calculator-ui";
import {
  catalogLabelKey,
  formatCalculatorResult,
  localizeDecimalText
} from "@/tools/calculator-input";

import { BuilderAmountRow, BuilderColumns, BuilderLine } from "./builder-ui";
import { CatalogNameField } from "./catalog-name-field";
import { LineMenuButton, UnitPicker } from "./line-menu";
import { neighbourInGroup, swapItems } from "./move-item";
import { LINE_VOLUME_UNITS, LINE_WEIGHT_UNITS } from "./recipe-builder-units";
import { useRecipeBuilder } from "./recipe-builder-provider";

const sameStage = (a: IngredientLine, b: IngredientLine) =>
  a.secondary === b.secondary;

/**
 * One ingredient as a short row (name, Brix, weight and volume); tapping it
 * opens its fields, and ⋮ holds moving and removing it.
 */
export function IngredientCard({
  line,
  index,
  catalog,
  unitDefaults,
  expanded,
  onToggle
}: {
  line: IngredientLine;
  index: number;
  catalog: readonly IngredientCatalogItem[];
  unitDefaults: RecipeUnitDefaults;
  expanded: boolean;
  onToggle: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { state, dispatch } = useRecipeBuilder();
  const { lineId } = line;
  const label = (unit: string) => t(`units.${unit}`, { defaultValue: unit });
  const displayName =
    line.ref.kind === "catalog"
      ? t(catalogLabelKey(line.name), { defaultValue: line.name })
      : line.name;
  const title = displayName || t("mobileRecipes.unnamedIngredient");
  // Converted amounts can be stored as 0.1171875; round like the recipe page.
  // An empty or zero amount (a new line) shows nothing.
  const amount = ({ value, unit }: { value: string; unit: string }) => {
    const number = parseNumber(value);
    if (!value.trim() || number === 0) return null;
    const shown = Number.isFinite(number)
      ? formatCalculatorResult(i18n.language, number, 3)
      : localizeDecimalText(i18n.language, value);
    return `${shown} ${label(unit)}`;
  };
  const weight = amount(line.amounts.weight);
  const volume = amount(line.amounts.volume);
  const brix = line.brix.trim()
    ? `${localizeDecimalText(i18n.language, line.brix)} ${t("BRIX")}`
    : null;
  const previous = neighbourInGroup(state.ingredients, index, -1, sameStage);
  const next = neighbourInGroup(state.ingredients, index, 1, sameStage);
  const move = (other: number) =>
    dispatch({
      type: "ingredient/reorder",
      ingredients: swapItems(state.ingredients, index, other)
    });

  return (
    <BuilderLine
      accessibilityLabel={[title, brix, weight, volume]
        .filter(Boolean)
        .join(", ")}
      amount={weight}
      amountDetail={volume}
      detail={brix}
      expanded={expanded}
      menu={
        <LineMenuButton
          actions={[
            ...(previous === null
              ? []
              : [
                  {
                    label: t("mobileRecipes.builder.moveUp"),
                    onPress: () => move(previous)
                  }
                ]),
            ...(next === null
              ? []
              : [
                  {
                    label: t("mobileRecipes.builder.moveDown"),
                    onPress: () => move(next)
                  }
                ]),
            {
              label: t(
                line.secondary
                  ? "mobileRecipes.builder.moveToPrimary"
                  : "mobileRecipes.builder.moveToSecondary"
              ),
              onPress: () =>
                dispatch({
                  type: "ingredient/setSecondary",
                  lineId,
                  secondary: !line.secondary
                })
            },
            {
              label: t("mobileRecipes.builder.remove"),
              destructive: true,
              onPress: () => dispatch({ type: "ingredient/remove", lineId })
            }
          ]}
          name={title}
        />
      }
      onToggle={onToggle}
      title={title}
    >
      <CatalogNameField
        catalog={catalog}
        customHint={t("mobileRecipes.builder.customIngredient")}
        label={t("ingredient")}
        name={displayName}
        onChangeName={(name) =>
          dispatch({ type: "ingredient/setName", lineId, name })
        }
        onSelect={(item) =>
          dispatch({ type: "ingredient/selectCatalog", lineId, item })
        }
        placeholder={t("mobileRecipes.builder.ingredientSearch")}
      />
      <BuilderColumns>
        <CalculatorField label={t("BRIX")}>
          <DecimalInput
            compact
            label={`${title}, ${t("BRIX")}`}
            onChangeText={(value) =>
              dispatch({ type: "ingredient/setBrix", lineId, brix: value })
            }
            value={line.brix}
          />
        </CalculatorField>
        <CalculatorField label={t("recipeBuilder.labels.secondary")}>
          <Switch
            accessibilityLabel={`${title}, ${t("recipeBuilder.labels.secondary")}`}
            onValueChange={(secondary) =>
              dispatch({ type: "ingredient/setSecondary", lineId, secondary })
            }
            style={{ alignSelf: "flex-start", minHeight: 44 }}
            value={line.secondary}
          />
        </CalculatorField>
      </BuilderColumns>
      {/* Weight and volume each get a full row, so long amounts fit beside their unit. */}
      <CalculatorField label={t("recipeBuilder.labels.weight")}>
        <BuilderAmountRow
          field={
            <DecimalInput
              compact
              label={`${title}, ${t("recipeBuilder.labels.weight")}, ${label(line.amounts.weight.unit)}`}
              onChangeText={(value) =>
                dispatch({ type: "ingredient/setWeightValue", lineId, value })
              }
              value={line.amounts.weight.value}
            />
          }
          unit={
            <UnitPicker
              label={t("mobileRecipes.builder.weightUnit")}
              onChange={(unit) =>
                dispatch({ type: "ingredient/setWeightUnit", lineId, unit })
              }
              optionLabel={label}
              options={LINE_WEIGHT_UNITS}
              value={line.amounts.weight.unit}
            />
          }
        />
      </CalculatorField>
      <CalculatorField label={t("recipeBuilder.labels.volume")}>
        <BuilderAmountRow
          field={
            <DecimalInput
              compact
              label={`${title}, ${t("recipeBuilder.labels.volume")}, ${label(line.amounts.volume.unit)}`}
              onChangeText={(value) =>
                dispatch({ type: "ingredient/setVolumeValue", lineId, value })
              }
              value={line.amounts.volume.value}
            />
          }
          unit={
            <UnitPicker
              label={t("mobileRecipes.builder.volumeUnit")}
              onChange={(unit) =>
                dispatch({ type: "ingredient/setVolumeUnit", lineId, unit })
              }
              optionLabel={label}
              options={LINE_VOLUME_UNITS}
              value={line.amounts.volume.unit}
            />
          }
        />
      </CalculatorField>
      <Button
        label={t(line.secondary ? "toNextTotalVolume" : "toNextBatchVolume", {
          volumeUnit: label(unitDefaults.volume)
        })}
        onPress={() => dispatch({ type: "ingredient/fillToNext", lineId })}
      />
    </BuilderLine>
  );
}
