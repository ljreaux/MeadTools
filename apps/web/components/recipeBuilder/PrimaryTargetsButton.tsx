"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { useRecipe } from "@/components/providers/RecipeProvider";
import { isValidNumber, parseNumber } from "@/lib/utils/validateInput";

import {
  InputGroup,
  InputGroupInput,
  InputGroupAddon
} from "@/components/ui/input-group";
import { Button } from "@/components/ui/button";
import Tooltip from "@/components/Tooltips";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@/components/ui/alert-dialog";

import { calcABV, calcOG } from "@meadtools/core/gravity";
import {
  currentPrimaryRatios,
  normalizeRatios,
  primaryOgBounds,
  primaryTargetLines,
  sumRatios,
  type PrimaryRatioDraft
} from "@meadtools/recipe-builder";
import { formatSgDisplay } from "@/lib/utils/gravityFormatting";

type TargetUnit = "SG" | "ABV";

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export default function PrimaryTargetsButton() {
  const { t, i18n } = useTranslation();

  const {
    data: { fg, unitDefaults, ingredients },
    setPrimaryTargetsWithRatios
  } = useRecipe();

  const [open, setOpen] = useState(false);
  const [{ og, volume }, setOgAndVolume] = useState({ og: "", volume: "" });
  const [targetUnit, setTargetUnit] = useState<TargetUnit>("SG");

  const primaryLines = useMemo(
    () => primaryTargetLines(ingredients),
    [ingredients]
  );
  const currentRatios = useMemo(
    () => currentPrimaryRatios(ingredients),
    [ingredients]
  );

  const [draftRatios, setDraftRatios] = useState<PrimaryRatioDraft[]>([]);
  const [lockToCurrent, setLockToCurrent] = useState(true);

  useEffect(() => {
    if (!open) return;
    setLockToCurrent(true);
    setDraftRatios(currentRatios);
  }, [open, currentRatios]);

  useEffect(() => {
    if (!open) return;
    if (lockToCurrent) setDraftRatios(currentRatios);
  }, [lockToCurrent, currentRatios, open]);

  const resetRatios = () => setDraftRatios(currentRatios);

  const ratiosSum = useMemo(() => sumRatios(draftRatios), [draftRatios]);

  const setPct = (lineId: string, next: string) => {
    if (!isValidNumber(next)) return;
    setDraftRatios((prev) =>
      prev.map((r) => (r.lineId === lineId ? { ...r, pct: next } : r))
    );
  };

  const normalize = () => setDraftRatios(normalizeRatios);

  const ogBounds = useMemo(
    () => primaryOgBounds(ingredients, draftRatios),
    [draftRatios, ingredients]
  );

  const estimatedFg = parseNumber(fg);
  const targetOg = useMemo(() => {
    const target = parseNumber(og);
    if (targetUnit === "SG") return target;

    try {
      return calcOG(target, estimatedFg);
    } catch {
      return NaN;
    }
  }, [estimatedFg, og, targetUnit]);

  const ogMaxFinite = Number.isFinite(ogBounds.maxOg);
  const maxTargetAbv = ogMaxFinite
    ? calcABV(Math.min(ogBounds.maxOg, 1.3), estimatedFg)
    : NaN;
  const enteredTarget = parseNumber(og);
  const ogTooHigh =
    og.trim() !== "" &&
    ogMaxFinite &&
    (targetUnit === "ABV"
      ? !Number.isFinite(enteredTarget) ||
        enteredTarget < 0 ||
        enteredTarget > maxTargetAbv
      : Number.isFinite(targetOg) &&
        targetOg > ogBounds.maxOg + 0.0005); // tiny tolerance

  const ogWarningText = useMemo(() => {
    const isAbv = targetUnit === "ABV";

    if (!ogMaxFinite) {
      if (ogBounds.reason === "non-fermentable")
        return t(
          isAbv
            ? "primaryTargets.abvImpossible"
            : "primaryTargets.ogImpossible"
        );
      return t(
        isAbv ? "primaryTargets.abvUnknown" : "primaryTargets.ogUnknown"
      );
    }

    const maxDisp = isAbv
      ? maxTargetAbv.toFixed(2)
      : ogBounds.maxOg.toFixed(3);

    if (ogTooHigh) {
      return t(
        isAbv ? "primaryTargets.abvTooHigh" : "primaryTargets.ogTooHigh",
        { maxDisp }
      );
    }

    return t(
      isAbv ? "primaryTargets.abvRange" : "primaryTargets.ogRange",
      { maxDisp }
    );
  }, [
    maxTargetAbv,
    ogMaxFinite,
    ogBounds,
    ogTooHigh,
    t,
    targetUnit
  ]);

  const canSubmit =
    og.trim() !== "" &&
    volume.trim() !== "" &&
    Number.isFinite(targetOg) &&
    primaryLines.length > 0 &&
    Number.isFinite(ratiosSum) &&
    Math.abs(ratiosSum - 100) < 0.5 &&
    !ogTooHigh; // NEW: block impossible OG (remove if you truly only want warning)

  const handleSubmit = () => {
    setPrimaryTargetsWithRatios({
      targetOg,
      targetVolume: parseNumber(volume),
      ratios: draftRatios.map((r) => ({
        lineId: r.lineId,
        pct: parseNumber(r.pct)
      }))
    });

    setOpen(false);
    setOgAndVolume({ og: "", volume: "" });
  };

  const handleTargetUnitChange = (nextUnit: TargetUnit) => {
    const currentTarget = parseNumber(og);

    if (!Number.isFinite(currentTarget) || !Number.isFinite(estimatedFg)) {
      setTargetUnit(nextUnit);
      return;
    }

    try {
      const convertedTarget =
        nextUnit === "ABV"
          ? calcABV(currentTarget, estimatedFg)
          : calcOG(currentTarget, estimatedFg);

      setTargetUnit(nextUnit);
      setOgAndVolume({
        og: convertedTarget.toFixed(nextUnit === "ABV" ? 2 : 3),
        volume
      });
    } catch {
      // Keep the current unit and value so the validation remains visible.
    }
  };

  const handleClose = () => {
    setOpen(false);
    setOgAndVolume({ og: "", volume: "" });
  };

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        onClick={() => setOpen(true)}
        disabled={primaryLines.length === 0}
      >
        {t("primaryTargets.open")}
      </Button>

      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              {t("primaryTargets.dialogTitle")}
              <Tooltip body={t("primaryTargets.tooltip")} />
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("primaryTargets.dialogDesc")}
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="grid gap-4 py-2">
            {/* OG */}
            <div className="grid gap-1">
              <InputGroup className="h-12">
                <InputGroupInput
                  placeholder={
                    targetUnit === "ABV"
                      ? t("placeholder.abv")
                      : t("placeholder.og")
                  }
                  value={og}
                  onChange={(e) => {
                    if (isValidNumber(e.target.value)) {
                      setOgAndVolume({ og: e.target.value, volume });
                    }
                  }}
                  inputMode="decimal"
                  onFocus={(e) => e.target.select()}
                  className="text-lg"
                  aria-invalid={ogTooHigh}
                />
                <InputGroupAddon
                  align="inline-end"
                  className="mr-1 whitespace-nowrap px-1 text-xs sm:text-sm"
                >
                  <Separator orientation="vertical" className="h-12" />
                  <Select
                    value={targetUnit}
                    onValueChange={(value) =>
                      handleTargetUnitChange(value as TargetUnit)
                    }
                  >
                    <SelectTrigger className="mr-2 w-24 border-none p-2">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="SG">{t("SG")}</SelectItem>
                      <SelectItem value="ABV">{t("ABV")}</SelectItem>
                    </SelectContent>
                  </Select>
                </InputGroupAddon>
              </InputGroup>

              <p
                className={[
                  "text-xs",
                  ogTooHigh ? "text-destructive" : "text-muted-foreground"
                ].join(" ")}
              >
                {ogWarningText}
              </p>
              {targetUnit === "ABV" && Number.isFinite(estimatedFg) ? (
                <p className="text-xs text-muted-foreground">
                  {t("primaryTargets.abvFgBasis", {
                    fg: formatSgDisplay(
                      estimatedFg,
                      i18n.resolvedLanguage ?? i18n.language
                    )
                  })}
                </p>
              ) : null}
            </div>

            {/* Volume */}
            <InputGroup className="h-12">
              <InputGroupInput
                placeholder={t("placeholder.volume")}
                value={volume}
                onChange={(e) => {
                  if (isValidNumber(e.target.value)) {
                    setOgAndVolume({ og, volume: e.target.value });
                  }
                }}
                inputMode="decimal"
                onFocus={(e) => e.target.select()}
                className="text-lg"
              />
              <InputGroupAddon
                align="inline-end"
                className="mr-1 text-xs sm:text-sm"
              >
                {unitDefaults.volume}
              </InputGroupAddon>
            </InputGroup>

            {/* Ratios header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <p className="text-sm font-medium">
                  {t("primaryTargets.ratios")}
                </p>

                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setLockToCurrent((v) => !v)}
                  aria-pressed={lockToCurrent}
                >
                  {!lockToCurrent
                    ? t("primaryTargets.locked")
                    : t("primaryTargets.unlocked")}
                </Button>

                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={resetRatios}
                  disabled={lockToCurrent}
                >
                  {t("reset")}
                </Button>
              </div>

              <div className="flex items-center gap-2">
                <p className="text-xs text-muted-foreground">
                  {t("primaryTargets.sum")}: {round2(ratiosSum)}%
                </p>

                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={normalize}
                  disabled={lockToCurrent}
                >
                  {t("primaryTargets.normalize")}
                </Button>
              </div>
            </div>

            {/* Ratios list */}
            <div className="grid gap-3">
              {draftRatios.map((r) => (
                <div
                  key={r.lineId}
                  className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center"
                >
                  <p className="text-sm truncate sm:col-span-2">
                    {r.name || t("unnamedIngredient")}
                  </p>

                  <InputGroup className="h-10">
                    <InputGroupInput
                      value={r.pct}
                      disabled={lockToCurrent}
                      onChange={(e) => setPct(r.lineId, e.target.value)}
                      inputMode="decimal"
                      onFocus={(e) => e.target.select()}
                      className="text-sm"
                    />
                    <InputGroupAddon
                      align="inline-end"
                      className="mr-1 text-xs"
                    >
                      %
                    </InputGroupAddon>
                  </InputGroup>
                </div>
              ))}
            </div>
          </div>

          <AlertDialogFooter>
            <AlertDialogCancel onClick={handleClose}>
              {t("cancel")}
            </AlertDialogCancel>

            <AlertDialogAction asChild>
              <Button onClick={handleSubmit} disabled={!canSubmit}>
                {t("SUBMIT")}
              </Button>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
