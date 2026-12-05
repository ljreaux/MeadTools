"use client";
import {
  type StabilizerPlan,
} from "@meadtools/brew-domain/stabilizer-plan";
import { useBrewStockChoice } from "../BrewStockField";
import { inventoryEntryLines } from "@meadtools/inventory-domain";
import type { BrewInventorySelection } from "@meadtools/api-contract/contracts";
import type { BrewContainerChange } from "@meadtools/api-contract/contracts";
import { useBrewContainerChoice } from "@/components/brews/BrewContainerFields";
import { reportBrewInventoryError } from "@/lib/brews/inventoryUiError";

import * as React from "react";
import { useTranslation } from "react-i18next";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import {
  BREW_TRACKER_DIALOG_CONTENT_CLASS,
  BREW_TRACKER_DIALOG_FOOTER_CLASS,
  BREW_TRACKER_WIDE_DIALOG_CONTENT_CLASS,
} from "@/components/brews/brewTrackerDialog";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DateTimePicker } from "@/components/ui/datetime-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { entryPayload } from "@/lib/utils/entryPayload";
import { calculateRecipeStabilizerResults } from "@meadtools/core/derived";
import { L_TO_VOLUME } from "@meadtools/core/recipe";
import {
  roundEditableAmount,
  scaleAdditiveSuggestions,
  scaleSecondaryIngredientSuggestions,
  type ScaledAdditiveSuggestion,
  type ScaledIngredientSuggestion,
} from "@meadtools/brew-domain/scaling";
import {
  secondaryStageState,
  supplementalStabilizerAdditions,
} from "@meadtools/brew-domain/stage-panels";
import { isValidNumber, parseNumber } from "@/lib/utils/validateInput";
import type {
  IngredientLine,
  RecipeUnitDefaults,
} from "@/types/recipeData";
import type { StagePanelProps } from "../stageConfig";
import {
  AmountUnitField,
  getBrewItemLabel,
  getPlannedIngredientAmounts,
  PlannedAdditionDialog,
  type PlannedAdditionDialogItem,
} from "./additionDialogShared";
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
  WorkRow,
} from "./StagePanelShared";

type AdditionSource = "recipe_ingredient" | "recipe_additive" | "manual";
type AdditionKind = "INGREDIENT" | "OTHER";

type PlannedSecondaryAddition = PlannedAdditionDialogItem;

function fmtVolumeWithZero(
  liters?: number | null,
  unit: RecipeUnitDefaults["volume"] = "gal",
  locale?: string,
) {
  return formatVolume(liters, unit, locale, { allowZero: true });
}

export function SecondaryStagePanel({
  t,
  status,
  ctx,
  helpers,
  warnings = [],
  readOnly = false,
}: StagePanelProps) {
  const { i18n } = useTranslation();
  const [additionDialog, setAdditionDialog] =
    React.useState<PlannedSecondaryAddition | null>(null);
  const [stabilizerDialogOpen, setStabilizerDialogOpen] = React.useState(false);
  const [bulkAgeConfirmOpen, setBulkAgeConfirmOpen] = React.useState(false);
  const [packageConfirmOpen, setPackageConfirmOpen] = React.useState(false);
  const [secondaryBeforeStabilizersOpen, setSecondaryBeforeStabilizersOpen] =
    React.useState(false);
  const [recipeNoteDialog, setRecipeNoteDialog] = React.useState<{
    text: string;
    recipeNoteId: string;
  } | null>(null);
  const [scaledSecondarySuggestions, setScaledSecondarySuggestions] =
    React.useState<Map<string, ScaledIngredientSuggestion>>(new Map());
  const [scaledAdditiveSuggestions, setScaledAdditiveSuggestions] =
    React.useState<Map<string, ScaledAdditiveSuggestion>>(new Map());
  const [loggingMissingSecondary, setLoggingMissingSecondary] =
    React.useState(false);
  const [loggingMissingAdditives, setLoggingMissingAdditives] =
    React.useState(false);
  const [loggingSupplementalStabilizers, setLoggingSupplementalStabilizers] =
    React.useState(false);
  const pendingSecondaryIngredientAction = React.useRef<
    (() => void | Promise<void>) | null
  >(null);

  const locale = i18n.resolvedLanguage;
  const state = React.useMemo(
    () => secondaryStageState(ctx.recipe, ctx.brew, (ph) => formatNumber(ph, 2, locale)),
    [ctx.recipe, ctx.brew, locale],
  );
  const secondaryLines = state.ingredients;
  const secondaryNotes = state.notes;
  const additiveLines = state.additives;
  const loggedIngredientIds = React.useMemo(
    () => new Set(ctx.recipe.actual.loggedRecipeIngredientIds),
    [ctx.recipe.actual.loggedRecipeIngredientIds],
  );
  const loggedAdditiveIds = React.useMemo(
    () => new Set(ctx.recipe.actual.loggedRecipeAdditiveIds),
    [ctx.recipe.actual.loggedRecipeAdditiveIds],
  );

  const canEdit = status === "current" && !readOnly;
  const recipeBaseVolumeL = state.recipeBaseVolumeL;
  const fmtNumber = (value?: number | null, decimals = 2) =>
    formatNumber(value, decimals, locale);
  const fmtGravity = (value?: number | null) => formatGravity(value, locale);
  const fmtVolume = (
    value?: number | null,
    unit: RecipeUnitDefaults["volume"] = "gal",
  ) => formatVolume(value, unit, locale);
  const fmtLoggedAmount = (
    addition?: { amount: number | null; unit: string | null } | null,
  ) => formatLoggedAmount(addition, locale);
  const missingSecondary = state.missingIngredients;
  const missingAdditives = state.missingAdditives;
  const ingredientDoneCount = state.ingredientsDone;
  const additiveDoneCount = state.additivesDone;
  const notesDoneCount = state.notesDone;
  const hasCurrentVolume = state.hasCurrentVolume;
  const canScaleSuggestions = canEdit && state.canScale;
  const readyForBulkAge = state.readyForBulkAge;
  const {
    stabilizerPlan,
    usesRecipeStabilizers,
    hasLoggedStabilizers,
    needsVolumeReading,
    supplemental: supplementalStabilizerPlan,
  } = state;

  const getScaledIngredientSuggestion = (lineId: string) =>
    scaledSecondarySuggestions.get(String(lineId));
  const getScaledAdditiveSuggestion = (lineId: string) =>
    scaledAdditiveSuggestions.get(String(lineId));

  const getSecondaryIngredientAmount = (line: IngredientLine) => {
    const scaled = getScaledIngredientSuggestion(line.lineId);
    if (scaled) return { amount: scaled.basisAmount, unit: scaled.basisUnit };
    return getIngredientAmount(line);
  };

  const getSecondaryIngredientPlannedAmounts = (line: IngredientLine) => {
    const planned = getPlannedIngredientAmounts(line);
    const scaled = getScaledIngredientSuggestion(line.lineId);
    if (!scaled) return planned;

    return {
      basis: planned.basis,
      weightAmount: scaled.weightAmount,
      weightUnit: scaled.weightUnit,
      volumeAmount: scaled.volumeAmount,
      volumeUnit: scaled.volumeUnit,
    };
  };

  const getSecondaryIngredientDisplay = (
    item: (typeof secondaryLines)[number],
  ) => {
    const scaled = getScaledIngredientSuggestion(item.line.lineId);
    if (!scaled) {
      return {
        amount: item.primary,
        detail: item.secondary
          ? `${t("brews.planned.altAmount", "Alt")}: ${item.secondary}`
          : null,
      };
    }

    const alternate =
      item.line.amounts.basis === "volume"
        ? `${fmtNumber(scaled.weightAmount)} ${scaled.weightUnit}`
        : `${fmtNumber(scaled.volumeAmount)} ${scaled.volumeUnit}`;

    return {
      amount: `${fmtNumber(scaled.basisAmount)} ${scaled.basisUnit}`,
      detail: `${t("brews.planned.altAmount", "Alt")}: ${alternate}`,
    };
  };

  const getSecondaryAdditiveAmount = (
    lineId: string,
    fallback: ReturnType<typeof getAdditiveAmount>,
  ) => {
    const scaled = getScaledAdditiveSuggestion(lineId);
    if (scaled) return { amount: scaled.amount, unit: scaled.unit };
    return fallback;
  };

  const getSecondaryAdditiveDisplay = (
    item: (typeof additiveLines)[number],
  ) => {
    const scaled = getScaledAdditiveSuggestion(item.line.lineId);
    return scaled ? `${fmtNumber(scaled.amount)} ${scaled.unit}` : item.amount;
  };

  const scaleSecondaryToCurrentVolume = () => {
    setScaledSecondarySuggestions(
      scaleSecondaryIngredientSuggestions({
        lines: ctx.recipe.secondaryIngredients,
        loggedIds: loggedIngredientIds,
        currentVolumeL: ctx.brew.current_volume_liters,
        recipeBaseVolumeL,
      }),
    );
  };

  const scaleAdditivesToCurrentVolume = () => {
    setScaledAdditiveSuggestions(
      scaleAdditiveSuggestions({
        lines: ctx.recipe.additives,
        loggedIds: loggedAdditiveIds,
        currentVolumeL: ctx.brew.current_volume_liters,
        recipeBaseVolumeL,
      }),
    );
  };

  const logMissingSecondary = async () => {
    if (loggingMissingSecondary) return;
    setLoggingMissingSecondary(true);
    try {
      await helpers.addAdditions(
        missingSecondary.map((item) => {
          const { amount, unit } = getSecondaryIngredientAmount(item.line);
          return {
            name: item.name,
            amount,
            unit,
            recipeIngredientId: String(item.line.lineId),
            kind: "INGREDIENT" as const,
            source: "recipe_ingredient" as const,
            meta: {
              plannedAmount: amount,
              plannedUnit: unit,
              ...getSecondaryIngredientPlannedAmounts(item.line),
              stage: "SECONDARY",
            },
          };
        }),
      );
    } catch (error) {
      reportBrewInventoryError(error, t);
    } finally {
      setLoggingMissingSecondary(false);
    }
  };

  const runSecondaryIngredientAction = (action: () => void | Promise<void>) => {
    if (loggingMissingSecondary) return;
    if (usesRecipeStabilizers && !hasLoggedStabilizers) {
      pendingSecondaryIngredientAction.current = action;
      setSecondaryBeforeStabilizersOpen(true);
      return;
    }

    void action();
  };

  const logMissingAdditives = async () => {
    if (loggingMissingAdditives) return;
    setLoggingMissingAdditives(true);
    try {
      await helpers.addAdditions(
        missingAdditives.map((item) => {
          const { amount, unit } = getSecondaryAdditiveAmount(
            item.line.lineId,
            getAdditiveAmount(item.line),
          );
          return {
            name: item.name,
            amount,
            unit,
            recipeAdditiveId: String(item.line.lineId),
            kind: "OTHER" as const,
            source: "recipe_additive" as const,
            meta: {
              plannedAmount: amount,
              plannedUnit: unit,
              stage: "SECONDARY",
            },
          };
        }),
      );
    } catch (error) {
      reportBrewInventoryError(error, t);
    } finally {
      setLoggingMissingAdditives(false);
    }
  };

  const logSupplementalStabilizers = async () => {
    if (!supplementalStabilizerPlan || !stabilizerPlan) return;
    if (loggingSupplementalStabilizers) return;
    setLoggingSupplementalStabilizers(true);

    try {
      const inputs = supplementalStabilizerAdditions(
        supplementalStabilizerPlan,
        stabilizerPlan,
        t(
          "brews.secondary.supplementalStabilizerNote",
          "Supplemental stabilizer addition after secondary dilution changed.",
        ),
      );

      if (inputs.length > 0) await helpers.addAdditions(inputs);
    } catch (error) {
      reportBrewInventoryError(error, t);
    } finally {
      setLoggingSupplementalStabilizers(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-4">
        <StatusTile
          label={t("brews.secondary.currentVolume", "Current volume")}
          value={fmtVolume(
            ctx.brew.current_volume_liters,
            stabilizerPlan?.volumeUnit,
          )}
          tone={hasCurrentVolume ? "ok" : "warn"}
        />
        <StatusTile
          label={t("brews.secondary.latestGravity", "Latest gravity")}
          value={fmtGravity(ctx.brew.latest_gravity)}
          tone="ok"
        />
        <StatusTile
          label={t("brews.secondary.additions", "Secondary additions")}
          value={`${ingredientDoneCount}/${secondaryLines.length}`}
          tone={missingSecondary.length === 0 ? "ok" : "warn"}
        />
        <StatusTile
          label={t("brewStage.BULK_AGE", "Bulk Age")}
          value={
            readyForBulkAge
              ? t("brews.secondary.ready", "Ready")
              : t("brews.secondary.needsReview", "Needs review")
          }
          tone={readyForBulkAge ? "ok" : "warn"}
        />
      </div>

      {state.plannedBottling ? (
        <div className="rounded-md border border-border bg-background/40 px-3 py-3 text-sm">
          <div className="font-medium">
            {t("brews.secondary.plannedBottlingVolume")}:{" "}
            {fmtVolume(state.plannedBottling.liters, state.plannedBottling.unit)}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("brews.secondary.bottlingLossDisclaimer")}
          </p>
        </div>
      ) : null}

      <div className="rounded-md border border-border bg-background/40 px-3 py-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="text-sm font-medium">
              {readyForBulkAge
                ? t(
                    "brews.secondary.focusReady",
                    "Ready to move into bulk aging",
                  )
                : t(
                    "brews.secondary.focusTracking",
                    "Keep secondary additions and volume current",
                  )}
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              {t(
                "brews.secondary.workflowHint",
                "Log additions as they happen and keep volume current before bulk aging.",
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {missingSecondary.length > 1 ? (
              <Button
                size="sm"
                variant="secondary"
                disabled={!canEdit || loggingMissingSecondary}
                onClick={() =>
                  runSecondaryIngredientAction(logMissingSecondary)
                }
              >
                {t(
                  "brews.secondary.logMissingAdditions",
                  "Log missing additions",
                )}
              </Button>
            ) : null}
            <Button
              size="sm"
              disabled={!canEdit}
              onClick={() => setBulkAgeConfirmOpen(true)}
            >
              {t("brews.secondary.moveToBulkAge", "Move to Bulk Age")}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={!canEdit}
              onClick={() => setPackageConfirmOpen(true)}
            >
              {t("brews.secondary.bottlePackage", "Bottle / Package")}
            </Button>
            {usesRecipeStabilizers && !hasLoggedStabilizers ? (
              <Button
                size="sm"
                variant="secondary"
                disabled={!canEdit || !stabilizerPlan}
                onClick={() => setStabilizerDialogOpen(true)}
              >
                {t("brews.secondary.logStabilizers", "Log stabilizers")}
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="secondary"
              disabled={!canEdit}
              onClick={() => helpers.openRecordVolume?.()}
            >
              {t("brews.actions.logVolume", "Record volume")}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={!canScaleSuggestions}
              onClick={scaleSecondaryToCurrentVolume}
            >
              {t(
                "brews.secondary.scaleSecondaryIngredients",
                "Scale secondary ingredients",
              )}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={!canScaleSuggestions}
              onClick={scaleAdditivesToCurrentVolume}
            >
              {t("brews.secondary.scaleAdditives", "Scale additives")}
            </Button>
          </div>
        </div>
      </div>

      {needsVolumeReading && stabilizerPlan ? (
        <div className="rounded-lg border border-yellow-500/40 bg-yellow-500/10 px-3 py-3 text-sm">
          <div className="font-medium text-yellow-700 dark:text-yellow-300">
            {t(
              "brews.secondary.recordVolumeAfterStabilizersTitle",
              "Record the updated volume",
            )}
          </div>
          <div className="mt-1 text-muted-foreground">
            {t(
              "brews.secondary.recordVolumeAfterStabilizersHelp",
              "You logged stabilizers. Record the actual volume now—secondary additions can increase batch volume and may require additional stabilizers.",
            )}
          </div>
          <div className="mt-3 max-w-sm">
            <InfoRow
              label={t(
                "brews.secondary.estimatedVolumeAfterStabilizers",
                "Estimated volume after secondary additions",
              )}
              value={fmtVolume(
                stabilizerPlan.adjustedTotalVolumeL,
                stabilizerPlan.volumeUnit,
              )}
            />
          </div>
          <div className="mt-3">
            <Button
              size="sm"
              variant="secondary"
              disabled={!canEdit}
              onClick={() => helpers.openRecordVolume?.()}
            >
              {t("brews.actions.logVolume", "Record volume")}
            </Button>
          </div>
        </div>
      ) : null}

      {supplementalStabilizerPlan ? (
        <div className="rounded-lg border border-destructive/50 bg-destructive/10 px-3 py-3 text-sm">
          <div className="font-medium text-destructive">
            {t(
              "brews.secondary.supplementalStabilizersTitle",
              "Additional stabilizers may be needed",
            )}
          </div>
          <div className="mt-1 text-muted-foreground">
            {t(
              "brews.secondary.supplementalStabilizersHelp",
              "The logged secondary additions increased dilution after stabilizers were logged. Review the supplemental amounts before adding them.",
            )}
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <InfoRow
              label={t("sorbate", "Sorbate")}
              value={`${fmtNumber(supplementalStabilizerPlan.additional.sorbate, 3)} g ${t(
                "brews.secondary.additionalNeeded",
                "additional",
              )}`}
            />
            <InfoRow
              label={
                supplementalStabilizerPlan.sulfiteForm === "campden"
                  ? t("campden", "Campden Tablets")
                  : supplementalStabilizerPlan.stabilizerType === "kmeta"
                    ? t("kMeta", "K-Meta")
                    : t("naMeta", "Na-Meta")
              }
              value={
                supplementalStabilizerPlan.sulfiteForm === "campden"
                  ? `${fmtNumber(supplementalStabilizerPlan.additional.campden, 2)} ${t("tablets", "tablets")} ${t(
                      "brews.secondary.additionalNeeded",
                      "additional",
                    )}`
                  : `${fmtNumber(supplementalStabilizerPlan.additional.sulfite, 3)} g ${t(
                      "brews.secondary.additionalNeeded",
                      "additional",
                    )}`
              }
            />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="destructive"
              disabled={!canEdit || loggingSupplementalStabilizers}
              onClick={logSupplementalStabilizers}
            >
              {t(
                "brews.secondary.logSupplementalStabilizers",
                "Log supplemental stabilizers",
              )}
            </Button>
          </div>
        </div>
      ) : null}

      <WarningsPanel warnings={warnings} defaultOpen />

      <Accordion
        type="multiple"
        defaultValue={["secondary-ingredients", "additives", "notes"]}
      >
        <AccordionItem value="secondary-ingredients">
          <AccordionTrigger>
            {t("brews.secondary.ingredients", "Secondary ingredients")} ·{" "}
            {ingredientDoneCount}/{secondaryLines.length}
          </AccordionTrigger>
          <AccordionContent>
            <div className="space-y-2">
              <Button
                size="sm"
                disabled={
                  !canEdit ||
                  missingSecondary.length === 0 ||
                  loggingMissingSecondary
                }
                onClick={() =>
                  runSecondaryIngredientAction(logMissingSecondary)
                }
              >
                {t("brews.secondary.logMissing", "Log missing")}
              </Button>
              {secondaryLines.length ? (
                <ul className="space-y-1">
                  {secondaryLines.map((item) => {
                    const isLogged = item.isLogged;
                    const loggedAddition = item.logged;
                    const { amount, unit } = getSecondaryIngredientAmount(
                      item.line,
                    );
                    const display = getSecondaryIngredientDisplay(item);
                    return (
                      <WorkRow
                        key={item.line.lineId}
                        title={getBrewItemLabel(t, item.name)}
                        detail={display.detail}
                        amount={
                          fmtLoggedAmount(loggedAddition) ?? display.amount
                        }
                        isLogged={isLogged}
                        disabled={!canEdit}
                        loggedLabel={t("brews.primary.logged", "Logged")}
                        actionLabel={t("brews.primary.log", "Log")}
                        onLog={() =>
                          runSecondaryIngredientAction(() =>
                            setAdditionDialog({
                              title: t(
                                "brews.secondary.logIngredient",
                                "Log secondary ingredient",
                              ),
                              name: item.recipeName,
                              kind: "INGREDIENT",
                              source: "recipe_ingredient",
                              amount,
                              unit,
                              ...getSecondaryIngredientPlannedAmounts(
                                item.line,
                              ),
                              recipeIngredientId: String(item.line.lineId),
                              meta: {
                                plannedAmount: amount,
                                plannedUnit: unit,
                                stage: "SECONDARY",
                              },
                            }),
                          )
                        }
                      />
                    );
                  })}
                </ul>
              ) : (
                <EmptyState>
                  {t(
                    "brews.secondary.noSecondaryIngredients",
                    "No secondary ingredients found in the linked recipe.",
                  )}
                </EmptyState>
              )}
            </div>
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="additives">
          <AccordionTrigger>
            {t("brews.secondary.recipeAdditives", "Recipe additives")} ·{" "}
            {additiveDoneCount}/{additiveLines.length}
          </AccordionTrigger>
          <AccordionContent>
            <div className="space-y-2">
              <Button
                size="sm"
                disabled={
                  !canEdit ||
                  missingAdditives.length === 0 ||
                  loggingMissingAdditives
                }
                onClick={logMissingAdditives}
              >
                {t(
                  "brews.secondary.logMissingAdditives",
                  "Log missing additives",
                )}
              </Button>
              {additiveLines.length ? (
                <ul className="space-y-1">
                  {additiveLines.map((item) => {
                    const isLogged = item.isLogged;
                    const loggedAddition = item.logged;
                    const { amount, unit } = getSecondaryAdditiveAmount(
                      item.line.lineId,
                      getAdditiveAmount(item.line),
                    );
                    return (
                      <WorkRow
                        key={item.line.lineId}
                        title={getBrewItemLabel(t, item.name)}
                        amount={
                          fmtLoggedAmount(loggedAddition) ??
                          getSecondaryAdditiveDisplay(item)
                        }
                        isLogged={isLogged}
                        disabled={!canEdit}
                        loggedLabel={t("brews.primary.logged", "Logged")}
                        actionLabel={t("brews.primary.log", "Log")}
                        onLog={() =>
                          setAdditionDialog({
                            title: t(
                              "brews.secondary.logAdditive",
                              "Log additive",
                            ),
                            name: item.recipeName,
                            kind: "OTHER",
                            source: "recipe_additive",
                            amount,
                            unit,
                            recipeAdditiveId: String(item.line.lineId),
                            meta: {
                              plannedAmount: amount,
                              plannedUnit: unit,
                              stage: "SECONDARY",
                            },
                          })
                        }
                      />
                    );
                  })}
                </ul>
              ) : (
                <EmptyState>
                  {t(
                    "brews.secondary.noRecipeAdditives",
                    "No recipe additives found.",
                  )}
                </EmptyState>
              )}
            </div>
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="notes">
          <AccordionTrigger>
            {t("brews.secondary.recipeNotes", "Recipe secondary notes")} ·{" "}
            {notesDoneCount}/{secondaryNotes.length}
          </AccordionTrigger>
          <AccordionContent>
            {secondaryNotes.length ? (
              <ul className="space-y-1">
                {secondaryNotes.map((item) => {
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
                          recipeNoteId: String(item.note.lineId),
                        });
                      }}
                    />
                  );
                })}
              </ul>
            ) : (
              <EmptyState>
                {t(
                  "brews.secondary.noRecipeNotes",
                  "No secondary notes found in the linked recipe.",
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
        defaultTitle={t("brews.secondary.logAddition", "Log addition")}
      />
      <LogStabilizersDialog
        open={stabilizerDialogOpen}
        onOpenChange={setStabilizerDialogOpen}
        plan={stabilizerPlan}
        onSave={async (inputs, extra) => {
          await helpers.addAdditions(inputs);
          if (extra?.phReading != null) {
            await helpers.addEntry(
              entryPayload.ph(
                extra.phReading,
                t(
                  "brews.secondary.stabilizerPhNote",
                  "pH reading recorded while logging stabilizers.",
                ),
                extra.datetime,
              ),
            );
          }
          setStabilizerDialogOpen(false);
        }}
      />
      <ConfirmBulkAgeDialog
        open={bulkAgeConfirmOpen}
        onOpenChange={setBulkAgeConfirmOpen}
        onConfirm={async (datetime, containers) => {
          await helpers.moveToStage("BULK_AGE", datetime, containers);
          setBulkAgeConfirmOpen(false);
        }}
      />
      <ConfirmPackageDialog
        open={packageConfirmOpen}
        onOpenChange={setPackageConfirmOpen}
        onConfirm={async (datetime, containers) => {
          await helpers.moveToStage("PACKAGED", datetime, containers);
          setPackageConfirmOpen(false);
        }}
      />
      <ConfirmSecondaryBeforeStabilizersDialog
        open={secondaryBeforeStabilizersOpen}
        onOpenChange={setSecondaryBeforeStabilizersOpen}
        onConfirm={async () => {
          const action = pendingSecondaryIngredientAction.current;
          pendingSecondaryIngredientAction.current = null;
          setSecondaryBeforeStabilizersOpen(false);
          await action?.();
        }}
      />
      <LogRecipeNoteDialog
        note={
          recipeNoteDialog
            ? {
                title: t(
                  "brews.secondary.recipeNoteTitle",
                  "Add recipe secondary note",
                ),
                text: recipeNoteDialog.text,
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
              "Recipe secondary note",
              {
                source: "recipe_secondary_note",
                recipeNoteId: recipeNoteDialog.recipeNoteId,
              },
              datetime,
            ),
          );
          setRecipeNoteDialog(null);
        }}
      />
    </div>
  );
}

function LogStabilizersDialog({
  open,
  onOpenChange,
  plan,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  plan: StabilizerPlan | null;
  onSave: (
    inputs: Array<{
      inventory?: BrewInventorySelection;
      name: string;
      amount?: number;
      unit?: string;
      note?: string;
      kind?: AdditionKind;
      source?: AdditionSource;
      meta?: Record<string, any>;
      datetime?: string;
    }>,
    extra?: { phReading?: number; datetime?: string },
  ) => Promise<void>;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage;
  const fmtNumber = (value?: number | null, decimals = 2) =>
    formatNumber(value, decimals, locale);
  const fmtVolume = (
    value?: number | null,
    unit: RecipeUnitDefaults["volume"] = "gal",
  ) => formatVolume(value, unit, locale);
  const fmtVolumeWithLocale = (
    value?: number | null,
    unit: RecipeUnitDefaults["volume"] = "gal",
  ) => fmtVolumeWithZero(value, unit, locale);
  const [ph, setPh] = React.useState("");
  const [takingPh, setTakingPh] = React.useState(true);
  const [stabilizerType, setStabilizerType] = React.useState<
    "kmeta" | "nameta"
  >("kmeta");
  const [sulfiteForm, setSulfiteForm] = React.useState<"powder" | "campden">(
    "powder",
  );
  const [sorbateAmount, setSorbateAmount] = React.useState("");
  const [sulfiteActualAmount, setSulfiteActualAmount] = React.useState("");
  const [phTouched, setPhTouched] = React.useState(false);
  const [sorbateTouched, setSorbateTouched] = React.useState(false);
  const [sulfiteTouched, setSulfiteTouched] = React.useState(false);
  const [datetime, setDatetime] = React.useState<Date>(new Date());
  const [isSaving, setIsSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open || !plan) return;
    setPh(plan.defaultPh);
    setTakingPh(true);
    setStabilizerType(plan.stabilizerType);
    setSulfiteForm("powder");
    setPhTouched(false);
    setSorbateTouched(false);
    setSulfiteTouched(false);
    setDatetime(new Date());
  }, [open, plan]);

  const parsedPh = takingPh && ph.trim() ? parseNumber(ph) : 3.6;
  const phForCalc = Number.isFinite(parsedPh) ? String(parsedPh) : "3.6";
  const phWasSkipped = !takingPh || !ph.trim();
  const results = calculateRecipeStabilizerResults({
    addingStabilizers: true,
    phReading: phForCalc,
    stabilizerType,
    totalVolumeL: plan?.volumeL ?? 0,
    abv: plan?.abv ?? 0,
  });
  const sulfiteName =
    stabilizerType === "kmeta"
      ? "Potassium metabisulfite"
      : "Sodium metabisulfite";
  const sulfiteShortName = stabilizerType === "kmeta" ? "K-Meta" : "Na-Meta";
  const sulfiteAdditionName =
    sulfiteForm === "powder" ? sulfiteName : "Campden tablets";
  const sulfiteAmount =
    sulfiteForm === "powder" ? results.sulfite : results.campden;
  const sulfiteUnit = sulfiteForm === "powder" ? "g" : "tablets";
  const editableSorbateAmount = roundEditableAmount(results.sorbate);
  const editableSulfiteAmount = roundEditableAmount(sulfiteAmount);
  const actualSorbateAmount = parseNumber(sorbateAmount);
  const actualSulfiteAmount = parseNumber(sulfiteActualAmount);
  const sorbateChanged =
    Number.isFinite(actualSorbateAmount) &&
    Math.abs(actualSorbateAmount - editableSorbateAmount) > 0.0005;
  const sulfiteChanged =
    Number.isFinite(actualSulfiteAmount) &&
    Math.abs(actualSulfiteAmount - editableSulfiteAmount) > 0.0005;

  React.useEffect(() => {
    if (!open || !plan) return;
    if (!sorbateTouched) setSorbateAmount(fmtNumber(editableSorbateAmount, 2));
    if (!sulfiteTouched)
      setSulfiteActualAmount(fmtNumber(editableSulfiteAmount, 2));
  }, [
    open,
    plan,
    editableSorbateAmount,
    sorbateTouched,
    editableSulfiteAmount,
    sulfiteForm,
    sulfiteTouched,
  ]);

  const stockData = [
    {
      kind: "OTHER",
      name: "Potassium sorbate",
      amount: Number.isFinite(actualSorbateAmount)
        ? actualSorbateAmount
        : editableSorbateAmount,
      unit: "g",
      meta: { stabilizerKind: "sorbate", stabilizerType },
    },
    {
      kind: "OTHER",
      name: sulfiteAdditionName,
      amount: Number.isFinite(actualSulfiteAmount)
        ? actualSulfiteAmount
        : editableSulfiteAmount,
      unit: sulfiteUnit,
      meta: { stabilizerKind: "sulfite", stabilizerType, sulfiteForm },
    },
  ];
  let stockLines: ReturnType<typeof inventoryEntryLines> = [];
  let invalidStockLines = false;
  try {
    stockLines = stockData.flatMap((data, index) =>
      inventoryEntryLines("ADDITION", data).map((line) => ({
        ...line,
        key: `${index}/${line.key}`,
      })),
    );
  } catch {
    invalidStockLines = true;
  }

  const stockChoice = useBrewStockChoice(
    null,
    undefined,
    "ADDITION",
    stockLines,
    invalidStockLines,
  );
  const stockSelection = (
    index: number,
  ): BrewInventorySelection | undefined => {
    const selection = stockChoice.selection();
    return selection?.mode === "items"
      ? {
          ...selection,
          items: selection.items
            .filter((item) => item.line_key.startsWith(`${index}/`))
            .map((item) => ({
              ...item,
              line_key: item.line_key.slice(String(index).length + 1),
            })),
        }
      : undefined;
  };

  if (!plan) return null;

  const commonMeta = {
    stage: "SECONDARY",
    stabilizer: true,
    volumeLiters: plan.volumeL,
    volumeDisplayValue: plan.volumeL * L_TO_VOLUME[plan.volumeUnit],
    volumeDisplayUnit: plan.volumeUnit,
    volumeSource: plan.volumeSource,
    abv: plan.abv,
    abvSource: plan.abvSource,
    baseVolumeLiters: plan.baseVolumeL,
    secondaryVolumeLiters: plan.secondaryVolumeL,
    adjustedTotalVolumeLiters: plan.adjustedTotalVolumeL,
    secondaryVolumeSource: plan.secondaryVolumeSource,
    secondaryVolumePartiallyPlanned: plan.secondaryVolumePartiallyPlanned,
    baseAbv: plan.baseAbv,
    dilutedAbv: plan.dilutedAbv,
    ph: Number(phForCalc),
    takingPh,
    phSource: phWasSkipped ? "default" : plan.phSource,
    phSkipped: phWasSkipped,
    stabilizerType,
  };

  const save = async () => {
    setIsSaving(true);
    try {
      const phReading = Number(phForCalc);
      const defaultPhReading = parseNumber(plan.defaultPh);
      const changedLoggedPh =
        plan.phSource === "latest_logged" &&
        phTouched &&
        Number.isFinite(defaultPhReading) &&
        Math.abs(phReading - defaultPhReading) > 0.0005;
      const shouldLogPhReading =
        takingPh &&
        Number.isFinite(phReading) &&
        (plan.phSource !== "latest_logged" || changedLoggedPh);

      await onSave(
        [
          {
            inventory: stockSelection(0),
            name: "Potassium sorbate",
            amount: Number.isFinite(actualSorbateAmount)
              ? actualSorbateAmount
              : results.sorbate,
            unit: "g",
            kind: "OTHER",
            source: "manual",
            datetime: datetime.toISOString(),
            note: t(
              "brews.secondary.stabilizerAdditionNote",
              "Stabilizer addition calculated for secondary.",
            ),
            meta: {
              ...commonMeta,
              stabilizerKind: "sorbate",
              calculatedAmount: results.sorbate,
              calculatedUnit: "g",
              actualAmountChanged: sorbateChanged,
              plannedAmount: Number.isFinite(actualSorbateAmount)
                ? actualSorbateAmount
                : results.sorbate,
              plannedUnit: "g",
            },
          },
          {
            inventory: stockSelection(1),
            name: sulfiteAdditionName,
            amount: Number.isFinite(actualSulfiteAmount)
              ? actualSulfiteAmount
              : sulfiteAmount,
            unit: sulfiteUnit,
            kind: "OTHER",
            source: "manual",
            datetime: datetime.toISOString(),
            note: t(
              "brews.secondary.stabilizerAdditionNote",
              "Stabilizer addition calculated for secondary.",
            ),
            meta: {
              ...commonMeta,
              stabilizerKind: "sulfite",
              sulfiteForm,
              calculatedAmount: sulfiteAmount,
              calculatedUnit: sulfiteUnit,
              actualAmountChanged: sulfiteChanged,
              plannedAmount: Number.isFinite(actualSulfiteAmount)
                ? actualSulfiteAmount
                : sulfiteAmount,
              plannedUnit: sulfiteUnit,
              sulfiteAmount: results.sulfite,
              sulfiteUnit: "g",
              campdenAmount: results.campden,
              campdenUnit: "tablets",
            },
          },
        ],
        shouldLogPhReading
          ? { phReading: Number(phForCalc), datetime: datetime.toISOString() }
          : undefined,
      );
      stockChoice.resetOperation();
    } catch (error) {
      reportBrewInventoryError(error, t);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={BREW_TRACKER_WIDE_DIALOG_CONTENT_CLASS}>
        <DialogHeader>
          <DialogTitle>
            {t("brews.secondary.logStabilizers", "Log stabilizers")}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-2 sm:grid-cols-3">
            <InfoRow
              label={t(
                "brews.secondary.baseVolumeForStabilizers",
                "Base volume",
              )}
              value={fmtVolume(plan.baseVolumeL, plan.volumeUnit)}
            />
            <InfoRow
              label={t(
                "brews.secondary.secondaryVolumeForStabilizers",
                "Secondary volume",
              )}
              value={fmtVolumeWithLocale(
                plan.secondaryVolumeL,
                plan.volumeUnit,
              )}
            />
            <InfoRow
              label={t(
                "brews.secondary.adjustedVolumeForStabilizers",
                "Adjusted volume",
              )}
              value={fmtVolume(plan.adjustedTotalVolumeL, plan.volumeUnit)}
            />
            <InfoRow
              label={t("brews.secondary.baseAbv", "Base ABV")}
              value={`${fmtNumber(plan.baseAbv)}%`}
            />
            <InfoRow
              label={t("brews.secondary.dilutedAbv", "Diluted ABV")}
              value={`${fmtNumber(plan.dilutedAbv)}%`}
            />
          </div>
          {plan.secondaryVolumePartiallyPlanned ? (
            <div className="rounded-md border border-yellow-500/30 bg-yellow-500/10 px-3 py-2 text-sm text-muted-foreground">
              {t(
                "brews.secondary.plannedSecondaryVolumeUsed",
                "Some secondary volume is still based on planned recipe amounts. Logging actual secondary additions will refine the stabilizer calculation.",
              )}
            </div>
          ) : null}

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-4">
              <Label>
                {t("brews.secondary.takingPh", "Taking a pH reading?")}
              </Label>
              <Switch checked={takingPh} onCheckedChange={setTakingPh} />
            </div>
            {takingPh ? (
              <div className="space-y-2">
                <Label>{t("pH", "pH")}</Label>
                <Input
                  inputMode="decimal"
                  value={ph}
                  onChange={(event) => {
                    if (!isValidNumber(event.target.value)) return;
                    setPh(event.target.value);
                    setPhTouched(true);
                  }}
                  placeholder="3.6"
                  onFocus={(event) => event.target.select()}
                />
              </div>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>{t("type", "Type")}</Label>
              <Select
                value={stabilizerType}
                onValueChange={(value) =>
                  setStabilizerType(value as "kmeta" | "nameta")
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="kmeta">{t("kMeta", "K-Meta")}</SelectItem>
                  <SelectItem value="nameta">
                    {t("naMeta", "Na-Meta")}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>{t("brews.secondary.sulfiteForm", "Sulfite form")}</Label>
              <Select
                value={sulfiteForm}
                onValueChange={(value) =>
                  setSulfiteForm(value as "powder" | "campden")
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="powder">{sulfiteShortName}</SelectItem>
                  <SelectItem value="campden">
                    {t("campden", "Campden Tablets")}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="rounded-md border border-border bg-muted/30 px-3 py-2 text-sm">
            <div className="font-medium">
              {t(
                "brews.secondary.calculatedStabilizers",
                "Calculated additions",
              )}
            </div>
            <div className="mt-2 space-y-1 text-muted-foreground">
              <div>
                {t("sorbate", "Sorbate")}: {fmtNumber(results.sorbate, 3)} g
              </div>
              <div>
                {sulfiteForm === "powder"
                  ? sulfiteShortName
                  : t("campden", "Campden Tablets")}
                : {fmtNumber(sulfiteAmount, sulfiteForm === "powder" ? 3 : 2)}{" "}
                {sulfiteUnit}
              </div>
            </div>
          </div>

          <div className="space-y-3 rounded-md border border-border bg-background/40 px-3 py-3">
            <div className="text-sm font-medium">
              {t("brews.secondary.actualAmounts", "Actual amounts")}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>{t("sorbate", "Sorbate")}</Label>
                <AmountUnitField
                  amount={sorbateAmount}
                  unit="g"
                  onAmountChange={(value) => {
                    if (!isValidNumber(value)) return;
                    setSorbateAmount(value);
                    setSorbateTouched(true);
                  }}
                />
              </div>
              <div className="space-y-2">
                <Label>
                  {sulfiteForm === "powder"
                    ? sulfiteShortName
                    : t("campden", "Campden Tablets")}
                </Label>
                <AmountUnitField
                  amount={sulfiteActualAmount}
                  unit={sulfiteUnit}
                  onAmountChange={(value) => {
                    if (!isValidNumber(value)) return;
                    setSulfiteActualAmount(value);
                    setSulfiteTouched(true);
                  }}
                />
              </div>
            </div>
            {sorbateChanged || sulfiteChanged ? (
              <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {t(
                  "brews.secondary.actualStabilizerWarning",
                  "Warning: actual stabilizer amounts differ from the calculated recommendation. Double-check before saving.",
                )}
              </div>
            ) : null}
          </div>

          {stockChoice.field}
          <div className="space-y-2">
            <Label>{t("date", "Date")}</Label>
            <DateTimePicker
              value={datetime}
              onChange={(value) => value && setDatetime(value)}
              hourCycle={12}
            />
          </div>
        </div>

        <DialogFooter className={BREW_TRACKER_DIALOG_FOOTER_CLASS}>
          <Button
            variant="secondary"
            onClick={() => onOpenChange(false)}
            disabled={isSaving}
          >
            {t("cancel", "Cancel")}
          </Button>
          <Button onClick={save} disabled={isSaving || !stockChoice.valid}>
            {t("save", "Save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-border bg-background/40 px-3 py-2">
      <div className="text-xs uppercase text-muted-foreground">{label}</div>
      <div className="mt-1 text-sm font-medium">{value}</div>
    </div>
  );
}

function ConfirmBulkAgeDialog({
  open,
  onOpenChange,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (
    datetime: string,
    containers?: BrewContainerChange,
  ) => Promise<void>;
}) {
  const { t } = useTranslation();
  const containers = useBrewContainerChoice(open, true);
  const [isSaving, setIsSaving] = React.useState(false);
  const [datetime, setDatetime] = React.useState<Date>(new Date());

  React.useEffect(() => {
    if (open) setDatetime(new Date());
  }, [open]);

  const confirm = async () => {
    setIsSaving(true);
    try {
      await onConfirm(datetime.toISOString(), containers.change());
    } catch (error) {
      reportBrewInventoryError(error, t);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={`${BREW_TRACKER_DIALOG_CONTENT_CLASS} sm:max-w-[480px]`}
      >
        <DialogHeader>
          <DialogTitle>
            {t("brews.secondary.confirmBulkAgeTitle", "Move to bulk aging?")}
          </DialogTitle>
        </DialogHeader>
        <div className="text-sm text-muted-foreground">
          {t(
            "brews.secondary.confirmBulkAgeHelp",
            "This moves the brew out of Secondary and into the bulk age stage.",
          )}
        </div>
        <div className="space-y-2">
          <Label>{t("date", "Date")}</Label>
          <DateTimePicker
            value={datetime}
            onChange={(value) => value && setDatetime(value)}
            hourCycle={12}
          />
        </div>
        {containers.field}
        <DialogFooter className={BREW_TRACKER_DIALOG_FOOTER_CLASS}>
          <Button
            variant="secondary"
            onClick={() => onOpenChange(false)}
            disabled={isSaving}
          >
            {t("cancel", "Cancel")}
          </Button>
          <Button onClick={confirm} disabled={isSaving || !containers.valid}>
            {t("brews.secondary.moveToBulkAge", "Move to Bulk Age")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ConfirmPackageDialog({
  open,
  onOpenChange,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (
    datetime: string,
    containers?: BrewContainerChange,
  ) => Promise<void>;
}) {
  const { t } = useTranslation();
  const containers = useBrewContainerChoice(open, true);
  const [isSaving, setIsSaving] = React.useState(false);
  const [datetime, setDatetime] = React.useState<Date>(new Date());

  React.useEffect(() => {
    if (open) setDatetime(new Date());
  }, [open]);

  const confirm = async () => {
    setIsSaving(true);
    try {
      await onConfirm(datetime.toISOString(), containers.change());
    } catch (error) {
      reportBrewInventoryError(error, t);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={`${BREW_TRACKER_DIALOG_CONTENT_CLASS} sm:max-w-[480px]`}
      >
        <DialogHeader>
          <DialogTitle>
            {t("brews.secondary.confirmPackageTitle", "Move to packaging?")}
          </DialogTitle>
        </DialogHeader>
        <div className="text-sm text-muted-foreground">
          {t(
            "brews.secondary.confirmPackageHelp",
            "This skips bulk aging and moves the brew directly to the packaged stage.",
          )}
        </div>
        <div className="space-y-2">
          <Label>{t("date", "Date")}</Label>
          <DateTimePicker
            value={datetime}
            onChange={(value) => value && setDatetime(value)}
            hourCycle={12}
          />
        </div>
        {containers.field}
        <DialogFooter className={BREW_TRACKER_DIALOG_FOOTER_CLASS}>
          <Button
            variant="secondary"
            onClick={() => onOpenChange(false)}
            disabled={isSaving}
          >
            {t("cancel", "Cancel")}
          </Button>
          <Button onClick={confirm} disabled={isSaving || !containers.valid}>
            {t("brews.secondary.bottlePackage", "Bottle / Package")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ConfirmSecondaryBeforeStabilizersDialog({
  open,
  onOpenChange,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const [isSaving, setIsSaving] = React.useState(false);

  const confirm = async () => {
    setIsSaving(true);
    try {
      await onConfirm();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={`${BREW_TRACKER_DIALOG_CONTENT_CLASS} sm:max-w-[480px]`}
      >
        <DialogHeader>
          <DialogTitle>
            {t(
              "brews.secondary.secondaryBeforeStabilizersTitle",
              "Log additions before stabilizers?",
            )}
          </DialogTitle>
        </DialogHeader>
        <div className="text-sm text-muted-foreground">
          {t(
            "brews.secondary.secondaryBeforeStabilizersHelp",
            "This recipe uses stabilizers. Secondary ingredients are usually logged after stabilizers so the dosage is based on the current volume and ABV.",
          )}
        </div>
        <DialogFooter className={BREW_TRACKER_DIALOG_FOOTER_CLASS}>
          <Button
            variant="secondary"
            onClick={() => onOpenChange(false)}
            disabled={isSaving}
          >
            {t("cancel", "Cancel")}
          </Button>
          <Button onClick={confirm} disabled={isSaving}>
            {t("continue", "Continue")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EmptyState({ children }: { children: React.ReactNode }) {
  return <div className="text-sm text-muted-foreground">{children}</div>;
}
