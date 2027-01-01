import { useRouter } from "expo-router";
import { useState } from "react";
import { Alert, Text, View } from "react-native";
import { useTranslation } from "react-i18next";

import { isValidNumber, parseNumber } from "@meadtools/core/numeric";
import { isValidLossPercentage } from "@meadtools/core/loss";

import { Button } from "@/components/button";
import {
  CalculatorField,
  CalculatorSwitch,
  DecimalInput,
  Segmented
} from "@/components/calculator-ui";
import { DisclosureIcon } from "@/components/disclosure-icon";
import { Pressable } from "@/components/pressable";
import {
  calculatorInputText,
  formatCalculatorResult,
  readCalculatorNumber
} from "@/tools/calculator-input";

import {
  abvTargetOutOfRange,
  convertTargetText,
  maxTargetAbv,
  TARGET_UNITS,
  targetOg,
  type TargetUnit
} from "./builder-targets";
import {
  BuilderAmountRow,
  BuilderCard,
  BuilderHeading,
  BuilderInfo,
  BuilderRow,
  BuilderText,
  BuilderValue,
  useBuilderStyles
} from "./builder-ui";
import { UnitPicker } from "./line-menu";
import {
  DEFAULT_VOLUME_UNITS,
  DEFAULT_WEIGHT_UNITS
} from "./recipe-builder-units";
import { useRecipeBuilder } from "./recipe-builder-provider";

function useUnitLabel() {
  const { t } = useTranslation();
  return (unit: string) => t(`units.${unit}`, { defaultValue: unit });
}

export function UnitsSection() {
  const { t } = useTranslation();
  const { state, dispatch } = useRecipeBuilder();
  const label = useUnitLabel();
  const { styles } = useBuilderStyles();
  const { unitDefaults } = state;
  return (
    <BuilderCard>
      <BuilderHeading>{t("UNITS")}</BuilderHeading>
      <View style={styles.lineRow}>
        <Text style={[styles.body, { flex: 1 }]}>
          {t("recipeBuilder.labels.weight")}
        </Text>
        <UnitPicker
          label={t("recipeBuilder.labels.weight")}
          onChange={(weight) =>
            dispatch({
              type: "setUnitDefaults",
              unitDefaults: { ...unitDefaults, weight }
            })
          }
          optionLabel={label}
          options={DEFAULT_WEIGHT_UNITS}
          value={unitDefaults.weight === "kg" ? "kg" : "lb"}
        />
      </View>
      <View style={styles.lineRow}>
        <Text style={[styles.body, { flex: 1 }]}>{t("nuteVolume")}</Text>
        <UnitPicker
          label={t("nuteVolume")}
          onChange={(volume) =>
            dispatch({
              type: "setUnitDefaults",
              unitDefaults: { ...unitDefaults, volume }
            })
          }
          optionLabel={label}
          options={DEFAULT_VOLUME_UNITS}
          value={unitDefaults.volume === "L" ? "L" : "gal"}
        />
      </View>
    </BuilderCard>
  );
}

/**
 * A target gravity typed as SG or ABV; switching converts the typed value at
 * the recipe's estimated FG, as the web forms do.
 */
export function TargetGravityField({
  value,
  unit,
  onChange,
  fg,
  invalid,
  message
}: {
  value: string;
  unit: TargetUnit;
  onChange: (value: string, unit: TargetUnit) => void;
  fg: string;
  invalid: boolean;
  message?: string | null;
}) {
  const { t, i18n } = useTranslation();
  const name = t(unit === "ABV" ? "placeholder.abv" : "placeholder.og");
  return (
    <CalculatorField
      label={name}
      hint={invalid ? null : message}
      warning={invalid ? message : null}
    >
      <BuilderAmountRow
        field={
          <DecimalInput
            invalid={invalid}
            label={`${name}, ${t(unit)}`}
            onChangeText={(text) => onChange(text, unit)}
            value={value}
          />
        }
        unit={
          <Segmented
            label={t("mobileRecipes.builder.targetUnit")}
            onChange={(next) =>
              onChange(
                convertTargetText(i18n.language, value, unit, next, fg),
                next
              )
            }
            optionLabel={(option) => t(option)}
            options={TARGET_UNITS}
            value={unit}
          />
        }
      />
    </CalculatorField>
  );
}

/** "Initial Details": replaces the ingredients with honey and water for a target OG and volume. */
export function InitialDetailsSection() {
  const { t } = useTranslation();
  const { state, dispatch } = useRecipeBuilder();
  const label = useUnitLabel();
  const { styles } = useBuilderStyles();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState({ value: "", unit: "SG" as TargetUnit });
  const [volume, setVolume] = useState("");

  const og = targetOg(target.value, target.unit, state.fg);
  const batchVolume = readCalculatorNumber(volume);
  const abvInvalid =
    target.unit === "ABV" && abvTargetOutOfRange(target.value, state.fg);
  const maxAbv = maxTargetAbv(state.fg);
  const canSubmit = og !== null && batchVolume !== null && !abvInvalid;

  const submit = () =>
    Alert.alert(t("desktop.confirm"), t("calculateDetailsDialog"), [
      { text: t("cancel"), style: "cancel" },
      {
        text: t("mobileRecipes.builder.apply"),
        onPress: () => {
          if (og === null || batchVolume === null) return;
          dispatch({ type: "setIngredientsToTarget", og, volume: batchVolume });
          setTarget({ value: "", unit: target.unit });
          setVolume("");
        }
      }
    ]);

  return (
    <BuilderCard>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((current) => !current)}
        style={styles.row}
      >
        <Text accessibilityRole="header" style={[styles.heading, { flex: 1 }]}>
          {t("initialDetails.title")}
        </Text>
        <DisclosureIcon open={open} />
      </Pressable>
      {open ? (
        <>
          <BuilderInfo>
            <BuilderText kind="muted">
              {t("tipText.desiredDetailsForm")}
            </BuilderText>
          </BuilderInfo>
          <TargetGravityField
            fg={state.fg}
            invalid={abvInvalid}
            message={
              abvInvalid && maxAbv !== null
                ? t("initialDetails.abvOutOfRange", {
                    maxDisp: maxAbv.toFixed(2)
                  })
                : null
            }
            onChange={(value, unit) => setTarget({ value, unit })}
            unit={target.unit}
            value={target.value}
          />
          <CalculatorField label={t("placeholder.volume")}>
            <DecimalInput
              label={`${t("placeholder.volume")}, ${label(state.unitDefaults.volume)}`}
              onChangeText={setVolume}
              value={volume}
            />
            <BuilderText kind="muted">
              {label(state.unitDefaults.volume)}
            </BuilderText>
          </CalculatorField>
          <Button
            disabled={!canSubmit}
            label={t("mobileRecipes.builder.apply")}
            onPress={submit}
            primary
          />
        </>
      ) : null}
    </BuilderCard>
  );
}

/** A percentage typed for the loss settings; valid values apply as typed. */
function LossPercentageField({
  label,
  percentage,
  onChange
}: {
  label: string;
  percentage: number;
  onChange: (value: number) => void;
}) {
  const { t, i18n } = useTranslation();
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? calculatorInputText(i18n.language, percentage, 2);
  const value = parseNumber(shown);
  const invalid =
    draft !== null &&
    (draft.trim() === "" ||
      !isValidNumber(draft) ||
      !isValidLossPercentage(value));
  return (
    <CalculatorField
      label={label}
      warning={invalid ? t("recipeBuilder.loss.invalid") : null}
    >
      <DecimalInput
        invalid={invalid}
        label={`${label}, %`}
        onChangeText={(next) => {
          setDraft(next);
          const parsed = parseNumber(next);
          if (
            next.trim() !== "" &&
            isValidNumber(next) &&
            isValidLossPercentage(parsed)
          )
            onChange(parsed);
        }}
        value={shown}
      />
    </CalculatorField>
  );
}

export function LossSection() {
  const { t, i18n } = useTranslation();
  const { view, dispatch } = useRecipeBuilder();
  const label = useUnitLabel();
  const loss = view.data.lossAdjustment;
  const { derived, estimatedLossPercentage, secondaryEstimatedPercentage } =
    view;
  const unit = label(derived.volumeUnit);
  const volume = (value: number) =>
    formatCalculatorResult(i18n.language, value, 2);

  return (
    <BuilderCard>
      <CalculatorSwitch
        label={t("recipeBuilder.loss.title")}
        onValueChange={(enabled) =>
          dispatch({ type: "loss/setEnabled", enabled })
        }
        value={loss.enabled}
      />
      {loss.enabled ? (
        <>
          <LossPercentageField
            // A new estimate replaces what is shown.
            key={`${loss.mode}:${loss.percentage}`}
            label={`${t("recipeBuilder.loss.percentage")} (%)`}
            onChange={(percentage) =>
              dispatch({ type: "loss/setManualPercentage", percentage })
            }
            percentage={loss.percentage}
          />
          {loss.mode === "manual" && estimatedLossPercentage !== null ? (
            <Button
              label={t("recipeBuilder.loss.useEstimate", {
                percentage: estimatedLossPercentage
              })}
              onPress={() =>
                dispatch({ type: "loss/setMode", mode: "estimated" })
              }
            />
          ) : loss.mode === "estimated" && estimatedLossPercentage !== null ? (
            <BuilderText kind="muted">
              {t("recipeBuilder.loss.automatic")}
            </BuilderText>
          ) : null}
          <BuilderText>
            {t("recipeBuilder.loss.postTransfer", {
              volume: volume(derived.postLossPrimaryVolume),
              unit
            })}
          </BuilderText>
          {estimatedLossPercentage === null ? (
            <BuilderText kind="muted">
              {t("recipeBuilder.loss.unavailable")}
            </BuilderText>
          ) : null}
          <BuilderInfo>
            <BuilderText kind="muted">
              {t("recipeBuilder.loss.shortDisclaimer")}
            </BuilderText>
            <BuilderText kind="muted">
              {t("recipeBuilder.loss.disclaimer")}
            </BuilderText>
          </BuilderInfo>
        </>
      ) : null}
      <CalculatorSwitch
        label={t("recipeBuilder.loss.secondaryTitle")}
        onValueChange={(enabled) =>
          dispatch({ type: "loss/setSecondaryEnabled", enabled })
        }
        value={loss.secondary?.enabled ?? false}
      />
      {loss.secondary?.enabled ? (
        <>
          <LossPercentageField
            key={`secondary:${loss.secondary.percentage}`}
            label={`${t("recipeBuilder.loss.percentage")} (%)`}
            onChange={(percentage) =>
              dispatch({ type: "loss/setSecondaryPercentage", percentage })
            }
            percentage={loss.secondary.percentage}
          />
          {secondaryEstimatedPercentage !== null ? (
            <Button
              label={t("recipeBuilder.loss.useSecondaryEstimate", {
                percentage: secondaryEstimatedPercentage
              })}
              onPress={() =>
                dispatch({
                  type: "loss/setSecondaryPercentage",
                  percentage: secondaryEstimatedPercentage
                })
              }
            />
          ) : null}
          <BuilderText>
            {t("recipeBuilder.loss.bottlingVolume", {
              volume: volume(derived.bottlingVolume),
              unit
            })}
          </BuilderText>
          <BuilderInfo>
            <BuilderText kind="muted">
              {t("recipeBuilder.loss.secondaryShortDisclaimer")}
            </BuilderText>
            <BuilderText kind="muted">
              {t("recipeBuilder.loss.secondaryDisclaimer")}
            </BuilderText>
          </BuilderInfo>
        </>
      ) : null}
    </BuilderCard>
  );
}

type Severity = "normal" | "warning" | "serious";
const ogSeverity = (og: number): Severity =>
  og > 1.16 ? "serious" : og > 1.125 ? "warning" : "normal";
const abvSeverity = (abv: number): Severity =>
  abv > 23 ? "serious" : abv > 20 ? "warning" : "normal";

export function ResultsSection() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { state, view, dispatch } = useRecipeBuilder();
  const label = useUnitLabel();
  const locale = i18n.language;
  const {
    ogPrimary,
    backsweetenedFg,
    primaryVolume,
    totalVolume,
    abv,
    delle,
    volumeUnit
  } = view.derived;
  const [backsweetenDraft, setBacksweetenDraft] = useState<string | null>(null);
  const hasPrimaryLines = state.ingredients.some(
    (line) => !line.secondary && line.category !== "water"
  );

  // The web builder shows results only once there is something to show.
  if (totalVolume <= 0 || ogPrimary <= 1) {
    return (
      <BuilderCard>
        <BuilderHeading>{t("results")}</BuilderHeading>
        <BuilderText kind="muted">
          {t("mobileRecipes.builder.resultsEmpty")}
        </BuilderText>
      </BuilderCard>
    );
  }

  const og = ogSeverity(ogPrimary);
  const alcohol = abvSeverity(abv);
  const warnings = [
    og === "serious"
      ? t("tipText.ogSeriousWarning")
      : og === "warning"
        ? t("tipText.ogWarning")
        : null,
    alcohol === "serious"
      ? t("tipText.abvSeriousWarning")
      : alcohol === "warning"
        ? t("tipText.abvWarning")
        : null
  ].filter((text): text is string => text !== null);
  const targetSg =
    backsweetenDraft === null ? null : readCalculatorNumber(backsweetenDraft);

  return (
    <BuilderCard
      tone={og === "serious" || alcohol === "serious" ? "error" : "normal"}
    >
      <BuilderHeading>{t("results")}</BuilderHeading>
      {/* OG and ABV are in the results bar above every step. */}
      <BuilderRow>
        <BuilderValue
          label={t("recipeBuilder.resultsLabels.totalPrimary")}
          unit={label(volumeUnit)}
          value={formatCalculatorResult(locale, primaryVolume, 3)}
        />
        <BuilderValue
          label={t("recipeBuilder.resultsLabels.totalSecondary")}
          unit={label(volumeUnit)}
          value={formatCalculatorResult(locale, totalVolume, 3)}
        />
        <BuilderValue
          label={t("recipeBuilder.resultsLabels.delle")}
          unit={t("DU")}
          value={formatCalculatorResult(locale, delle, 0, true)}
        />
      </BuilderRow>
      {warnings.map((warning) => (
        <BuilderText
          key={warning}
          kind={og === "serious" || alcohol === "serious" ? "error" : "body"}
        >
          {warning}
        </BuilderText>
      ))}
      <Button
        disabled={!hasPrimaryLines}
        label={t("primaryTargets.open")}
        onPress={() => router.push("/recipes/primary-targets")}
      />
      <CalculatorField
        label={t("recipeBuilder.resultsLabels.estFG")}
        hint={t("tipText.estimatedFg")}
      >
        <DecimalInput
          label={t("recipeBuilder.resultsLabels.estFG")}
          onChangeText={(fg) => dispatch({ type: "setFg", fg })}
          value={state.fg}
        />
      </CalculatorField>
      <CalculatorField
        label={t("recipeBuilder.resultsLabels.backFG")}
        hint={t("tipText.backsweetenedFg")}
      >
        {backsweetenDraft === null ? (
          <>
            <BuilderValue
              hideLabel
              label={t("recipeBuilder.resultsLabels.backFG")}
              value={formatCalculatorResult(locale, backsweetenedFg, 3, true)}
            />
            <Button
              label={t("mobileRecipes.builder.adjustBacksweetening")}
              onPress={() =>
                setBacksweetenDraft(
                  calculatorInputText(
                    locale,
                    Math.round(backsweetenedFg * 1000) / 1000,
                    3
                  )
                )
              }
            />
          </>
        ) : (
          <>
            <DecimalInput
              invalid={targetSg === null}
              label={t("recipeBuilder.resultsLabels.backFG")}
              onChangeText={setBacksweetenDraft}
              value={backsweetenDraft}
            />
            <BuilderRow>
              <Button
                grow
                label={t("cancel")}
                onPress={() => setBacksweetenDraft(null)}
              />
              <Button
                disabled={targetSg === null}
                grow
                label={t("mobileRecipes.builder.apply")}
                onPress={() => {
                  if (targetSg === null) return;
                  dispatch({
                    type: "adjustSecondaryToTargetBacksweetenedFg",
                    targetSg
                  });
                  setBacksweetenDraft(null);
                }}
                primary
              />
            </BuilderRow>
          </>
        )}
      </CalculatorField>
    </BuilderCard>
  );
}

export function ScaleSection() {
  const { t, i18n } = useTranslation();
  const { state, view, dispatch } = useRecipeBuilder();
  const label = useUnitLabel();
  const [target, setTarget] = useState("");
  const [primaryOnly, setPrimaryOnly] = useState(false);
  const { primaryVolume, totalVolume } = view.derived;
  const current = primaryOnly ? primaryVolume : totalVolume;
  const targetVolume = readCalculatorNumber(target);
  const unit = label(state.unitDefaults.volume);

  return (
    <BuilderCard>
      <BuilderHeading>{t("scale.title")}</BuilderHeading>
      <Segmented
        label={t("mobileRecipes.builder.scaleBy")}
        onChange={(mode) => setPrimaryOnly(mode === "primary")}
        optionLabel={(mode) =>
          t(
            mode === "primary"
              ? "mobileRecipes.builder.scalePrimary"
              : "mobileRecipes.builder.scaleTotal"
          )
        }
        options={["total", "primary"] as const}
        value={primaryOnly ? "primary" : "total"}
      />
      <BuilderValue
        label={t(primaryOnly ? "scale.currentPrimary" : "scale.current")}
        unit={unit}
        value={formatCalculatorResult(i18n.language, current, 3)}
      />
      <CalculatorField
        label={`${t(primaryOnly ? "scale.targetPrimary" : "scale.target")} (${unit})`}
      >
        <DecimalInput
          label={`${t(primaryOnly ? "scale.targetPrimary" : "scale.target")}, ${unit}`}
          onChangeText={setTarget}
          value={target}
        />
      </CalculatorField>
      <Button
        disabled={
          totalVolume === 0 || primaryVolume === 0 || targetVolume === null
        }
        label={t("scale.title")}
        onPress={() => {
          if (targetVolume === null) return;
          dispatch({
            type: "scaleRecipe",
            targetVolume,
            mode: primaryOnly ? "primary" : "total"
          });
        }}
      />
    </BuilderCard>
  );
}
