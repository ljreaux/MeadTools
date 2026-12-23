import { router } from "expo-router";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { calcABV } from "@meadtools/core/gravity";
import { isValidNumber, parseNumber } from "@meadtools/core/numeric";
import {
  currentPrimaryRatios,
  normalizeRatios,
  primaryOgBounds,
  sumRatios,
  type PrimaryRatioDraft
} from "@meadtools/recipe-builder";

import { Button } from "@/components/button";
import {
  CalculatorField,
  CalculatorScreen,
  CalculatorSwitch,
  DecimalInput
} from "@/components/calculator-ui";
import { TargetGravityField } from "@/recipes/builder-sections";
import {
  estimatedFg,
  targetOg,
  type TargetUnit
} from "@/recipes/builder-targets";
import { BuilderCard, BuilderRow, BuilderText } from "@/recipes/builder-ui";
import { useRecipeBuilder } from "@/recipes/recipe-builder-provider";
import {
  formatCalculatorResult,
  readCalculatorNumber
} from "@/tools/calculator-input";

/**
 * "Set Primary Targets": rescales the primary fermentables to a target OG (or
 * ABV) and volume at the chosen sugar ratios, like the web dialog.
 */
export default function PrimaryTargetsScreen() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const { state, dispatch } = useRecipeBuilder();
  const { ingredients, fg, unitDefaults } = state;
  const current = useMemo(
    () => currentPrimaryRatios(ingredients),
    [ingredients]
  );
  const [target, setTarget] = useState({ value: "", unit: "SG" as TargetUnit });
  const [volume, setVolume] = useState("");
  // Null while the form follows the recipe's current ratios.
  const [edited, setEdited] = useState<PrimaryRatioDraft[] | null>(null);
  const ratios = edited ?? current;

  const bounds = primaryOgBounds(ingredients, ratios);
  const sum = sumRatios(ratios);
  const og = targetOg(target.value, target.unit, fg);
  const finalGravity = estimatedFg(fg);
  const maxFinite = Number.isFinite(bounds.maxOg);
  const maxAbv =
    maxFinite && finalGravity !== null
      ? calcABV(Math.min(bounds.maxOg, 1.3), finalGravity)
      : NaN;
  const typed = readCalculatorNumber(target.value);
  const tooHigh =
    target.value.trim() !== "" &&
    maxFinite &&
    (target.unit === "ABV"
      ? typed === null || typed < 0 || typed > maxAbv
      : og !== null && og > bounds.maxOg + 0.0005);
  const isAbv = target.unit === "ABV";
  const maxDisp = isAbv ? maxAbv.toFixed(2) : bounds.maxOg.toFixed(3);
  const rangeMessage = !maxFinite
    ? t(
        bounds.reason === "non-fermentable"
          ? isAbv
            ? "primaryTargets.abvImpossible"
            : "primaryTargets.ogImpossible"
          : isAbv
            ? "primaryTargets.abvUnknown"
            : "primaryTargets.ogUnknown"
      )
    : t(
        tooHigh
          ? isAbv
            ? "primaryTargets.abvTooHigh"
            : "primaryTargets.ogTooHigh"
          : isAbv
            ? "primaryTargets.abvRange"
            : "primaryTargets.ogRange",
        { maxDisp }
      );
  const targetVolume = readCalculatorNumber(volume);
  const canSubmit =
    og !== null &&
    targetVolume !== null &&
    ratios.length > 0 &&
    Math.abs(sum - 100) < 0.5 &&
    !tooHigh;
  const volumeUnit = t(`units.${unitDefaults.volume}`, {
    defaultValue: unitDefaults.volume
  });

  const setPct = (lineId: string, pct: string) => {
    if (!isValidNumber(pct)) return;
    setEdited(
      ratios.map((ratio) =>
        ratio.lineId === lineId ? { ...ratio, pct } : ratio
      )
    );
  };

  return (
    <CalculatorScreen>
      <BuilderText kind="muted">{t("primaryTargets.dialogDesc")}</BuilderText>
      <TargetGravityField
        fg={fg}
        invalid={tooHigh}
        message={rangeMessage}
        onChange={(value, unit) => setTarget({ value, unit })}
        unit={target.unit}
        value={target.value}
      />
      {isAbv && finalGravity !== null ? (
        <BuilderText kind="muted">
          {t("primaryTargets.abvFgBasis", {
            fg: formatCalculatorResult(locale, finalGravity, 3, true)
          })}
        </BuilderText>
      ) : null}
      <CalculatorField label={`${t("placeholder.volume")} (${volumeUnit})`}>
        <DecimalInput
          label={`${t("placeholder.volume")}, ${volumeUnit}`}
          onChangeText={setVolume}
          value={volume}
        />
      </CalculatorField>
      <BuilderCard>
        <CalculatorSwitch
          label={t("primaryTargets.unlocked")}
          onValueChange={(editing) => setEdited(editing ? current : null)}
          value={edited !== null}
        />
        <BuilderText kind="muted">
          {edited === null
            ? t("primaryTargets.locked")
            : `${t("primaryTargets.sum")}: ${formatCalculatorResult(locale, sum, 2)}%`}
        </BuilderText>
        {ratios.map((ratio) => {
          const name = ratio.name || t("unnamedIngredient");
          return (
            <CalculatorField key={ratio.lineId} label={`${name} (%)`}>
              {edited === null ? (
                <BuilderText>{`${formatCalculatorResult(locale, parseNumber(ratio.pct), 2)}%`}</BuilderText>
              ) : (
                <DecimalInput
                  label={`${name}, %`}
                  onChangeText={(pct) => setPct(ratio.lineId, pct)}
                  value={ratio.pct}
                />
              )}
            </CalculatorField>
          );
        })}
        {edited !== null ? (
          <BuilderRow>
            <Button
              grow
              label={t("reset")}
              onPress={() => setEdited(current)}
            />
            <Button
              grow
              label={t("primaryTargets.normalize")}
              onPress={() => setEdited(normalizeRatios(ratios))}
            />
          </BuilderRow>
        ) : null}
      </BuilderCard>
      <Button
        disabled={!canSubmit}
        label={t("mobileRecipes.builder.apply")}
        onPress={() => {
          if (og === null || targetVolume === null) return;
          dispatch({
            type: "setPrimaryTargetsWithRatios",
            targetOg: og,
            targetVolume,
            ratios: ratios.map((ratio) => ({
              lineId: ratio.lineId,
              pct: parseNumber(ratio.pct)
            }))
          });
          router.back();
        }}
        primary
      />
    </CalculatorScreen>
  );
}
