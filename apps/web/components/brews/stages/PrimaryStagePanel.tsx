"use client";

import { calculateGoFermFromYeastAmount } from "@meadtools/brew-domain/planned-additions";
import { primaryStageState, type PrimaryStageState } from "@meadtools/brew-domain/stage-panels";
import { reportBrewInventoryError } from "@/lib/brews/inventoryUiError";
import { loggedYeastAmountG } from "@meadtools/brew-domain";

import * as React from "react";
import { useTranslation } from "react-i18next";
import type { StagePanelProps } from "../stageConfig";
import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger
} from "@/components/ui/accordion";
import { BREW_ENTRY_TYPE } from "@/lib/brewEnums";
import { entryPayload } from "@/lib/utils/entryPayload";
import { LogYeastDialog } from "@/components/brews/LogYeastDialog";
import {
  formatGravity,
  formatLoggedAmount,
  formatNumber,
  formatVolume,
  getAdditiveAmount,
  getIngredientAmount,
  LogRecipeNoteDialog,
  StatusTile,
  WarningsPanel,
  WorkRow
} from "./StagePanelShared";
import {
  getBrewItemLabel,
  getUnitLabel,
  getPlannedIngredientAmounts,
  PlannedAdditionDialog,
  type PlannedAdditionDialogItem
} from "./additionDialogShared";

const goFermOptions = [
  { value: "Go-Ferm", label: "nuteResults.gfTypes.gf" },
  { value: "protect", label: "nuteResults.gfTypes.gfProtect" },
  { value: "sterol-flash", label: "nuteResults.gfTypes.gfSterol" }
] as const;

type PlannedAddition = PlannedAdditionDialogItem;

export function PrimaryStagePanel({
  t,
  status,
  ctx,
  helpers,
  warnings = [],
  readOnly = false
}: StagePanelProps) {
  const { i18n } = useTranslation();
  const [additionDialog, setAdditionDialog] =
    React.useState<PlannedAddition | null>(null);
  const [yeastDialogMode, setYeastDialogMode] = React.useState<
    "planned" | "manual" | null
  >(null);
  const [recipeNoteDialog, setRecipeNoteDialog] = React.useState<{
    text: string;
    recipeNoteId: string;
  } | null>(null);
  const [loggingMissingIngredients, setLoggingMissingIngredients] =
    React.useState(false);
  const state = React.useMemo(
    () => primaryStageState(ctx.recipe, ctx.brew.current_volume_liters),
    [ctx.recipe, ctx.brew.current_volume_liters]
  );
  const {
    missingIngredients,
    suggestedOg,
    nutrientBasis,
    hasNutrientBasis,
    ogDiffersFromSuggestion,
    estimatedFg,
    finalGravity,
    fgOutsideEstimate,
    hasPlannedGoFerm,
    hasLoggedGoFerm,
    hasLoggedOg,
    hasLoggedYeast,
    hasCurrentVolume: hasLoggedSecondaryVolume,
    pitchPending,
    nutrientsPending,
    fgPending,
    transferPending
  } = { ...state, nutrientBasis: ctx.recipe.actual.nutrientBasis };
  const canEdit = status === "current" && !readOnly;
  const locale = i18n.resolvedLanguage;
  const fmtNumber = (value?: number | null, decimals = 2) =>
    formatNumber(value, decimals, locale);
  const fmtGravity = (value?: number | null) => formatGravity(value, locale);
  const primaryVolumeUnit =
    ctx.recipe.recipeData?.unitDefaults.volume ??
    ctx.recipe.derived?.volume.unit ??
    "gal";
  const fmtVolume = (value?: number | null) =>
    formatVolume(value, primaryVolumeUnit, locale);
  const fmtLoggedAmount = (
    addition?: { amount: number | null; unit: string | null } | null
  ) => formatLoggedAmount(addition, locale);
  const nutrientDisabledReason =
    state.nutrientBlock === "needOg"
      ? t("brews.primary.nutrientsNeedOg", "Log OG first.")
      : state.nutrientBlock === "needYeast"
        ? t(
            "brews.primary.nutrientsNeedYeast",
            "Log yeast before nutrient additions."
          )
        : state.nutrientBlock === "needGoFerm"
          ? t(
              "brews.primary.nutrientsNeedGoFermDecision",
              "Log Go-Ferm or mark it not used before nutrient additions."
            )
          : null;
  const actualYeastAmountG = loggedYeastAmountG(ctx.recipe.actual.yeastAddition);
  const yeastRowTitle = state.yeast.name;
  const yeastRowAmount = state.yeast.amount
    ? state.yeast.logged
      ? `${fmtNumber(state.yeast.amount.value)} ${getUnitLabel(t, state.yeast.amount.unit)}`
      : `${fmtNumber(state.yeast.amount.value)} g`
    : null;
  const goFerm = ctx.recipe.nutrientPlan?.derived.goFerm;
  const plannedGoFermType =
    ctx.recipe.nutrientPlan?.effectiveData.inputs.goFermType || "Go-Ferm";
  const defaultGoFermAmount = state.goFerm?.amount ?? goFerm?.amount;
  const defaultGoFermWater = state.goFerm?.waterMl ?? goFerm?.water;
  const loggedGoFerm = ctx.recipe.actual.goFermAddition;
  const loggedGoFermUsed = loggedGoFerm?.meta?.goFermUsed !== false;
  const loggedGoFermWater = state.goFerm?.loggedWaterMl ?? null;
  const goFermRowTitle =
    loggedGoFerm?.name || t("brews.primary.goFerm", "Go-Ferm");
  const goFermRowAmount =
    loggedGoFerm && !loggedGoFermUsed
      ? "0 g"
      : typeof loggedGoFerm?.amount === "number"
        ? `${fmtNumber(loggedGoFerm.amount)} ${loggedGoFerm.unit || "g"}`
        : `${fmtNumber(defaultGoFermAmount)} g`;
  const goFermRowDetail =
    loggedGoFerm && !loggedGoFermUsed
      ? t("brews.primary.goFermNotUsed", "Go-Ferm not used.")
      : typeof loggedGoFermWater === "number"
        ? `${fmtNumber(loggedGoFermWater, 0)} mL ${t("water", "water")}`
        : `${fmtNumber(defaultGoFermWater, 0)} mL ${t("water", "water")}`;
  const logGoFerm = () =>
    setAdditionDialog({
      title: t("brews.primary.logGoFerm", "Log Go-Ferm"),
      name: plannedGoFermType,
      kind: "NUTRIENT",
      source: "recipe_go_ferm",
      amount: defaultGoFermAmount,
      unit: "g",
      meta: {
        goFerm: true,
        nutrientKey:plannedGoFermType==='protect'?'goFermProtect':plannedGoFermType==='sterol-flash'?'goFermSterolFlash':'goFerm',
        goFermUsed: true,
        actualYeastAmount: actualYeastAmountG,
        actualYeastUnit: actualYeastAmountG != null ? "g" : undefined,
        plannedAmount: goFerm?.amount,
        plannedUnit: "g",
        plannedWaterAmount: defaultGoFermWater,
        recipePlannedWaterAmount: goFerm?.water,
        plannedWaterUnit: "mL"
      }
    });
  const nextNutrientRow = state.nextNutrient;
  // Only unlogged rows are opened, so their components are the planned ones.
  const openNutrientRow = (row: Pick<PrimaryStageState["nutrients"][number], "index" | "components">) => {
    const total = row.components.reduce((sum, item) => sum + item.amount, 0);
    setAdditionDialog({
      title: t("brews.primary.logNutrients", "Log nutrients"),
      name: t("brews.primary.nutrientAddition", "Nutrient addition {{index}}", {
        index: row.index
      }),
      kind: "NUTRIENT",
      source: "recipe_nutrient",
      amount: total,
      unit: "g",
      components: row.components,
      meta: {
        nutrientAdditionIndex: row.index,
        plannedTotalAmount: total,
        plannedUnit: "g"
      }
    });
  };
  const markGoFermNotUsed = async () => {
    await helpers.addAddition({
      name:
        ctx.recipe.nutrientPlan?.effectiveData.inputs.goFermType || "Go-Ferm",
      kind: "NUTRIENT",
      source: "recipe_go_ferm",
      amount: 0,
      unit: "g",
      note: t("brews.primary.goFermNotUsed", "Go-Ferm not used."),
      meta: {
        goFerm: true,
        nutrientKey:plannedGoFermType==='protect'?'goFermProtect':plannedGoFermType==='sterol-flash'?'goFermSterolFlash':'goFerm',
        goFermUsed: false,
        plannedAmount: goFerm?.amount,
        plannedUnit: "g",
        plannedWaterAmount: goFerm?.water,
        plannedWaterUnit: "mL"
      }
    });
  };
  const logMissingIngredients = async () => {
    if (loggingMissingIngredients) return;
    setLoggingMissingIngredients(true);
    try {
      await helpers.addAdditions(
        missingIngredients.map((item) => {
          const { amount, unit } = getIngredientAmount(item.line);
          return {
            name: item.name,
            amount,
            unit,
            recipeIngredientId: String(item.line.lineId),
            source: "recipe_ingredient" as const,
            meta: { plannedAmount: amount, plannedUnit: unit, catalogReference:item.line.ref.kind==='catalog'?{catalog:'ingredient',id:String(item.line.ref.ingredientId)}:undefined }
          };
        })
      );
    } catch (error) {
      reportBrewInventoryError(error, t);
    } finally {
      setLoggingMissingIngredients(false);
    }
  };
  const workflowFocus = {
    pitch: t("brews.primary.focusPitch", "Pitch yeast and record starting details"),
    nutrients: t("brews.primary.focusNutrients", "Keep up with nutrient additions"),
    fg: t("brews.primary.focusFg", "Take final gravity when fermentation is finished"),
    transfer: t("brews.primary.focusTransfer", "Transfer to secondary and record the new volume"),
    ready: t("brews.primary.focusReady", "Ready to move to secondary")
  }[state.focus];

  const openReading = () => {
    helpers.openAddEntry?.({
      allowedTypes: [
        BREW_ENTRY_TYPE.GRAVITY,
        BREW_ENTRY_TYPE.TEMPERATURE,
        BREW_ENTRY_TYPE.PH
      ]
    });
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-4">
        <StatusTile
          label={t("brews.primary.og", "Original gravity")}
          value={
            ctx.recipe.actual.originalGravity
              ? fmtGravity(ctx.recipe.actual.originalGravity.gravity)
              : typeof suggestedOg === "number" &&
                  Number.isFinite(suggestedOg) &&
                  suggestedOg > 1
                ? t(
                    "brews.primary.suggestedOgAvailable",
                    "Suggested OG available"
                  )
                : "—"
          }
          tone={
            ctx.recipe.actual.originalGravity && !ogDiffersFromSuggestion
              ? "ok"
              : "warn"
          }
        />
        <StatusTile
          label={t("brews.primary.fg", "Final gravity")}
          value={fmtGravity(finalGravity)}
          tone={
            ctx.recipe.actual.finalGravity
              ? fgOutsideEstimate
                ? "warn"
                : "ok"
              : "warn"
          }
        />
        <StatusTile
          label={t("brews.primary.currentVolume", "Current volume")}
          value={fmtVolume(ctx.brew.current_volume_liters)}
          tone={ctx.brew.current_volume_liters ? "ok" : "warn"}
        />
        <StatusTile
          label={t("brews.primary.yeast", "Yeast")}
          value={ctx.recipe.actual.yeastAddition?.name ?? "—"}
          tone={ctx.recipe.actual.yeastAddition ? "ok" : "warn"}
        />
      </div>

      {ctx.recipe.recipeData?.lossAdjustment?.enabled && ctx.recipe.derived ? (
        <div className="rounded-md border border-border bg-background/40 px-3 py-3 text-sm">
          <div className="font-medium">
            {t("brews.primary.plannedTransferVolume")}: {fmtVolume(ctx.recipe.derived.volume.postLossPrimaryL)}
            {" · "}{ctx.recipe.derived.volume.lossPercentage}%
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("brews.primary.lossDisclaimer")}
          </p>
          {hasLoggedSecondaryVolume ? (
            <p className="mt-1 text-xs text-muted-foreground">
              {t("brews.primary.measuredVolumeUsed")}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="rounded-md border border-border bg-background/40 px-3 py-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="text-sm font-medium">{workflowFocus}</div>
            <div className="mt-1 text-xs text-muted-foreground">
              {t(
                "brews.primary.workflowHint",
                "Use the sections below for planned items; keep notes and readings available any time."
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {missingIngredients.length > 0 ? (
              <Button
                size="sm"
                variant="secondary"
                disabled={!canEdit || loggingMissingIngredients}
                onClick={logMissingIngredients}
              >
                {t(
                  "brews.primary.logMissingIngredients",
                  "Log missing ingredients"
                )}
              </Button>
            ) : null}
            {pitchPending && !hasNutrientBasis ? (
              <Button
                size="sm"
                disabled={!canEdit}
                onClick={() => helpers.openOriginalGravityDialog?.()}
              >
                {t("brews.actions.logOg", "Log OG")}
              </Button>
            ) : null}
            {pitchPending && !hasLoggedYeast ? (
              <Button
                size="sm"
                disabled={!canEdit}
                onClick={() =>
                  setYeastDialogMode(ctx.recipe.yeast ? "planned" : "manual")
                }
              >
                {t("brews.actions.logYeast", "Log yeast")}
              </Button>
            ) : null}
            {pitchPending && hasPlannedGoFerm && !hasLoggedGoFerm ? (
              <Button size="sm" disabled={!canEdit} onClick={logGoFerm}>
                {t("brews.actions.logGoFerm", "Log Go-Ferm")}
              </Button>
            ) : null}
            {nutrientsPending && nextNutrientRow ? (
              <Button
                size="sm"
                disabled={!canEdit || Boolean(nutrientDisabledReason)}
                onClick={() => openNutrientRow(nextNutrientRow)}
              >
                {t("brews.primary.logNextNutrient", "Log next nutrient")}
              </Button>
            ) : null}
            {fgPending ? (
              <Button
                size="sm"
                onClick={() => helpers.openFinalGravityDialog?.()}
                disabled={!canEdit}
              >
                {t("brews.actions.logFg", "Log FG")}
              </Button>
            ) : null}
            {transferPending ? (
              <Button
                size="sm"
                onClick={() => helpers.openRecordVolume?.()}
                disabled={!canEdit}
              >
                {t(
                  "brews.actions.logSecondaryVolume",
                  "Record secondary volume"
                )}
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="secondary"
              disabled={!canEdit}
              onClick={() => helpers.openStageMoveReview?.("SECONDARY")}
            >
              {t("brews.moveToSecondary", "Move to Secondary")}
            </Button>
            {hasLoggedOg ? (
              <Button
                size="sm"
                variant="secondary"
                disabled={!canEdit}
                onClick={openReading}
              >
                {t("brews.actions.logReading", "Log reading")}
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      <WarningsPanel warnings={warnings} defaultOpen />

      {fgOutsideEstimate ? (
        <div className="rounded-lg border border-yellow-500/30 bg-yellow-500/10 p-3 text-sm">
          {t(
            "brews.warn.finalGravityEstimateMismatchWithValues",
            "Final gravity is not close to the recipe’s estimated FG."
          )}{" "}
          {t("brews.primary.estimatedFg", "Estimated FG")}:{" "}
          {fmtGravity(estimatedFg)}, {t("brews.primary.loggedFg", "Logged FG")}:{" "}
          {fmtGravity(finalGravity)}.
        </div>
      ) : null}

      {ogDiffersFromSuggestion && nutrientBasis ? (
        <div className="rounded-lg border border-yellow-500/30 bg-yellow-500/10 p-3 text-sm">
          {t(
            "brews.primary.ogDiffersFromSuggestion",
            "Logged OG differs from the suggested OG used for planning."
          )}{" "}
          {t("brews.primary.suggestedOg", "Suggested OG")}:{" "}
          {fmtGravity(suggestedOg)}, {t("brews.primary.loggedOg", "Logged OG")}:{" "}
          {fmtGravity(nutrientBasis.basis.chosenOg)}.
        </div>
      ) : null}

      <Accordion type="multiple" defaultValue={["yeast", "ingredients"]}>
        <AccordionItem value="yeast">
          <AccordionTrigger>
            {t("brews.primary.yeast", "Yeast")} ·{" "}
            {ctx.recipe.actual.yeastAddition
              ? t("brews.primary.logged", "Logged")
              : t("brews.primary.required", "Required")}
          </AccordionTrigger>
          <AccordionContent>
            <div className="space-y-2">
              {ctx.recipe.yeast || ctx.recipe.actual.yeastAddition ? (
                <WorkRow
                  title={yeastRowTitle || t("brews.primary.yeast", "Yeast")}
                  amount={yeastRowAmount}
                  isLogged={Boolean(ctx.recipe.actual.yeastAddition)}
                  disabled={!canEdit}
                  onLog={() => setYeastDialogMode("planned")}
                  loggedLabel={t("brews.primary.logged", "Logged")}
                  actionLabel={t("brews.primary.log", "Log")}
                />
              ) : null}

              {ctx.recipe.nutrientPlan?.derived.goFerm.amount ? (
                <div className="space-y-2">
                  <WorkRow
                    title={goFermRowTitle}
                    detail={goFermRowDetail}
                    amount={goFermRowAmount}
                    isLogged={hasLoggedGoFerm}
                    disabled={!canEdit}
                    onLog={logGoFerm}
                    loggedLabel={t("brews.primary.logged", "Logged")}
                    actionLabel={t("brews.primary.log", "Log")}
                  />
                  {!hasLoggedGoFerm ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={!canEdit}
                      onClick={markGoFermNotUsed}
                    >
                      {t("brews.primary.markGoFermNotUsed", "Mark not used")}
                    </Button>
                  ) : null}
                </div>
              ) : null}

              {!hasLoggedYeast ? (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!canEdit}
                  onClick={() => setYeastDialogMode("manual")}
                >
                  {ctx.recipe.yeast
                    ? t(
                        "brews.primary.logDifferentYeast",
                        "Log different yeast"
                      )
                    : t("brews.actions.logYeast", "Log yeast")}
                </Button>
              ) : null}
            </div>
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="ingredients">
          <AccordionTrigger>
            {t("brews.primary.ingredients", "Primary ingredients")} ·{" "}
            {state.ingredientsDone}/{state.ingredients.length}
          </AccordionTrigger>
          <AccordionContent>
            <div className="space-y-2">
              <Button
                size="sm"
                disabled={
                  !canEdit ||
                  missingIngredients.length === 0 ||
                  loggingMissingIngredients
                }
                onClick={logMissingIngredients}
              >
                {t("brews.primary.logMissing", "Log missing")}
              </Button>
              {state.ingredients.length ? (
                <ul className="space-y-1">
                  {state.ingredients.map((item) => {
                    const isLogged = item.isLogged;
                    const loggedAddition = item.logged;
                    const { amount, unit } = getIngredientAmount(item.line);
                    return (
                      <WorkRow
                        key={item.line.lineId}
                        title={getBrewItemLabel(t, item.name)}
                        detail={
                          item.secondary
                            ? `${t("brews.planned.altAmount", "Alt")}: ${item.secondary}`
                            : null
                        }
                        amount={fmtLoggedAmount(loggedAddition) ?? item.primary}
                        isLogged={isLogged}
                        disabled={!canEdit}
                        loggedLabel={t("brews.primary.logged", "Logged")}
                        actionLabel={t("brews.primary.log", "Log")}
                        onLog={() =>
                          setAdditionDialog({
                            title: t(
                              "brews.primary.logIngredient",
                              "Log ingredient"
                            ),
                            name: item.recipeName,
                            kind: "INGREDIENT",
                            source: "recipe_ingredient",
                            amount,
                            unit,
                            ...getPlannedIngredientAmounts(item.line),
                            recipeIngredientId: String(item.line.lineId),
                            meta: { plannedAmount: amount, plannedUnit: unit, catalogReference:item.line.ref.kind==='catalog'?{catalog:'ingredient',id:String(item.line.ref.ingredientId)}:undefined }
                          })
                        }
                      />
                    );
                  })}
                </ul>
              ) : (
                <EmptyState>
                  {t(
                    "brews.primary.noPrimaryIngredients",
                    "No primary ingredients found in the linked recipe."
                  )}
                </EmptyState>
              )}
            </div>
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="additives">
          <AccordionTrigger>
            {t("brews.primary.additives", "Planned additives")} ·{" "}
            {state.additivesDone}/{state.additives.length}
          </AccordionTrigger>
          <AccordionContent>
            {state.additives.length ? (
              <ul className="space-y-1">
                {state.additives.map((item) => {
                  const isLogged = item.isLogged;
                  const loggedAddition = item.logged;
                  const { amount, unit } = getAdditiveAmount(item.line);
                  return (
                    <WorkRow
                      key={item.line.lineId}
                      title={getBrewItemLabel(t, item.name)}
                      amount={fmtLoggedAmount(loggedAddition) ?? item.amount}
                      isLogged={isLogged}
                      disabled={!canEdit}
                      loggedLabel={t("brews.primary.logged", "Logged")}
                      actionLabel={t("brews.primary.log", "Log")}
                      onLog={() =>
                        setAdditionDialog({
                          title: t("brews.primary.logAdditive", "Log additive"),
                          name: item.recipeName,
                          kind: "OTHER",
                          source: "recipe_additive",
                          amount,
                          unit,
                          recipeAdditiveId: String(item.line.lineId),
                          meta: { plannedAmount: amount, plannedUnit: unit }
                        })
                      }
                    />
                  );
                })}
              </ul>
            ) : (
              <EmptyState>
                {t(
                  "brews.primary.noAdditives",
                  "No planned additives found in the linked recipe."
                )}
              </EmptyState>
            )}
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="nutrients">
          <AccordionTrigger>
            {t("brews.primary.nutrients", "Nutrients")} · {state.nutrientsDone}/
            {state.nutrients.length}
          </AccordionTrigger>
          <AccordionContent>
            {state.nutrients.length ? (
              <div className="space-y-2">
                <div className="rounded-md border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                  {t(
                    "brews.primary.nutrientsRecipeBuilderNotice",
                    "This schedule uses logged OG, linked primary additions, yeast, and Go-Ferm. Change the schedule settings in the recipe builder for now."
                  )}
                </div>
                {state.nutrientsUsingPlannedIngredients ? (
                  <div className="rounded-md border border-yellow-500/30 bg-yellow-500/10 px-3 py-2 text-xs text-muted-foreground">
                    {t(
                      "brews.primary.nutrientsUsingPlannedIngredients",
                      "Some linked primary ingredients have not been logged yet, so their planned amounts are being used for nutrient recalculation."
                    )}
                  </div>
                ) : null}
                {state.nutrientsRemainingAfterPlan ? (
                  <div className="rounded-md border border-yellow-500/30 bg-yellow-500/10 px-3 py-2 text-xs text-muted-foreground">
                    {t(
                      "brews.primary.nutrientsRemainingAfterPlan",
                      "Planned nutrient additions are complete, but some nutrient amount remains. Add an extra nutrient addition to finish the schedule."
                    )}
                  </div>
                ) : null}
                <ul className="space-y-1">
                  {state.nutrients.map((row) => {
                    const { isLogged, total } = row;
                    const displayComponents = row.components;
                    return (
                      <WorkRow
                        key={row.index}
                        title={t(
                          "brews.primary.nutrientAddition",
                          "Nutrient addition {{index}}",
                          {
                            index: row.index
                          }
                        )}
                        detail={displayComponents
                          .map(
                            (item) =>
                              `${getBrewItemLabel(t, item.name)}: ${fmtNumber(item.amount)} ${item.unit}`
                          )
                          .join(", ")}
                        amount={`${fmtNumber(total)} g`}
                        isLogged={isLogged}
                        disabled={!canEdit || Boolean(nutrientDisabledReason)}
                        disabledReason={nutrientDisabledReason}
                        loggedLabel={t("brews.primary.logged", "Logged")}
                        actionLabel={t("brews.primary.log", "Log")}
                        onLog={() => openNutrientRow(row)}
                      />
                    );
                  })}
                </ul>
              </div>
            ) : (
              <EmptyState>
                {t(
                  "brews.primary.noNutrients",
                  "No planned nutrient additions found."
                )}
              </EmptyState>
            )}
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="notes">
          <AccordionTrigger>
            {t("brews.primary.recipeNotes", "Recipe primary notes")} ·{" "}
            {state.notesDone}/{state.notes.length}
          </AccordionTrigger>
          <AccordionContent>
            {state.notes.length ? (
              <ul className="space-y-1">
                {state.notes.map((item) => {
                  const isLogged = item.isLogged;
                  return (
                    <WorkRow
                      key={item.note.lineId}
                      title={item.text}
                      isLogged={isLogged}
                      disabled={!canEdit}
                      loggedLabel={t("brews.primary.logged", "Logged")}
                      actionLabel={t("brews.primary.addNote", "Add")}
                      onLog={() => {
                        setRecipeNoteDialog({
                          text: item.text,
                          recipeNoteId: String(item.note.lineId)
                        });
                      }}
                    />
                  );
                })}
              </ul>
            ) : (
              <EmptyState>
                {t(
                  "brews.primary.noRecipeNotes",
                  "No primary notes found in the linked recipe."
                )}
              </EmptyState>
            )}
          </AccordionContent>
        </AccordionItem>
      </Accordion>

      <PlannedAdditionDialog
        planned={additionDialog}
        onOpenChange={(open) => {
          if (!open) setAdditionDialog(null);
        }}
        onSave={async (input) => {
          await helpers.addAddition(input);
          setAdditionDialog(null);
        }}
        defaultTitle={t("brews.primary.logAddition", "Log addition")}
        goFermOptions={goFermOptions}
        calculateGoFermFromYeastAmount={calculateGoFermFromYeastAmount}
        includeEmptyComponents
        nutrientNotice="This records the recalculated recipe nutrient addition. Change the schedule settings in the recipe builder for now."
      />
      <LogYeastDialog
        open={yeastDialogMode != null}
        onOpenChange={(open) => {
          if (!open) setYeastDialogMode(null);
        }}
        planned={yeastDialogMode === "planned" ? ctx.recipe.yeast : null}
        forceManual={yeastDialogMode === "manual"}
        onSave={async (input) => {
          await helpers.addAddition(input);
          setYeastDialogMode(null);
        }}
      />
      <LogRecipeNoteDialog
        note={
          recipeNoteDialog
            ? {
                title: t(
                  "brews.primary.recipeNoteTitle",
                  "Add recipe primary note"
                ),
                text: recipeNoteDialog.text
              }
            : null
        }
        onOpenChange={(open) => {
          if (!open) setRecipeNoteDialog(null);
        }}
        onSave={async (datetime) => {
          if (!recipeNoteDialog) return;
          await helpers.addEntry(
            entryPayload.note(
              recipeNoteDialog.text,
              "Recipe primary note",
              {
                source: "recipe_primary_note",
                recipeNoteId: recipeNoteDialog.recipeNoteId
              },
              datetime
            )
          );
          setRecipeNoteDialog(null);
        }}
      />
    </div>
  );
}

function EmptyState({ children }: { children: React.ReactNode }) {
  return <div className="text-sm text-muted-foreground">{children}</div>;
}
