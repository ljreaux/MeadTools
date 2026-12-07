"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import { FlaskConical } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import type { StagePanelProps } from "../stageConfig";
import { plannedStageSummary } from "@meadtools/brew-domain/stage-panels";

import { formatNumber, type buildAdditiveLines, type buildIngredientLines } from "./StagePanelShared";
import { getBrewItemLabel } from "./additionDialogShared";

export function PlannedStagePanel({
  t,
  ctx,
  readOnly = false
}: StagePanelProps) {
  const { i18n } = useTranslation();
  const locale = i18n.resolvedLanguage;
  const fmtNumber = (value?: number | null, decimals = 2) =>
    formatNumber(value, decimals, locale);
  const summary = React.useMemo(
    () => plannedStageSummary(ctx.recipe, ctx.hasRecipeLinked),
    [ctx.recipe, ctx.hasRecipeLinked]
  );
  const { hasRecipe, primaryList, secondaryList, additiveList, yeast, nutrients, stabilizers } = summary;
  const primaryPrepCardCount = [yeast, nutrients, stabilizers].filter(Boolean).length;
  const stabilizerSpansFull = Boolean(stabilizers) && primaryPrepCardCount % 2 === 1;

  return (
    <div className="space-y-5">
      {!hasRecipe ? (
        <section className="rounded-md border border-border bg-background/40 p-3 space-y-3">
          <div className="space-y-1">
            <div className="text-sm font-medium">
              {t("brews.planned.linkRecipeTitle", "Link a recipe")}
            </div>
            <div className="text-sm text-muted-foreground">
              {t(
                "brews.planned.linkRecipeRequiredHelp",
                "Brew tracking needs a linked recipe before primary can start."
              )}
            </div>
          </div>
          {!readOnly ? (
            <Button asChild size="sm">
              <Link href={`/account/brews/${ctx.brew.id}/link`}>
                {t("brews.planned.linkRecipeAction", "Link recipe")}
              </Link>
            </Button>
          ) : null}
        </section>
      ) : null}

      <IngredientList
        t={t}
        title={t("brews.planned.grabList", "What to grab for primary")}
        empty={
          hasRecipe
            ? t(
                "brews.planned.noGrabItems",
                "No primary ingredients found in the linked recipe."
              )
            : t(
                "brews.planned.noManualGrabItems",
                "No planned ingredients are available until a recipe is linked."
              )
        }
        items={primaryList}
      />

      {hasRecipe && (yeast || nutrients || stabilizers) ? (
        <section className="grid gap-3 md:grid-cols-2">
          {yeast ? (
            <InfoBlock
              icon={<FlaskConical className="h-4 w-4" />}
              title={t("brews.planned.yeast", "Yeast")}
              rows={[
                {
                  label: t("yeastStrain", "Strain"),
                  value: yeast.name || "—"
                },
                {
                  label: t("brews.planned.yeastAmount", "Amount"),
                  value:
                    typeof yeast.plannedAmountG === "number"
                      ? `${fmtNumber(yeast.plannedAmountG)} g`
                      : "—"
                },
                {
                  label: t("Go-Ferm", "Go-Ferm"),
                  value:
                    yeast.goFermGrams != null
                      ? `${fmtNumber(yeast.goFermGrams)} g`
                      : t("none", "None")
                },
                {
                  label: t("brews.planned.goFermWater", "Go-Ferm water"),
                  value:
                    yeast.goFermWaterMl != null
                      ? `${fmtNumber(yeast.goFermWaterMl)} mL`
                      : t("none", "None")
                }
              ]}
            />
          ) : null}

          {nutrients ? (
            <InfoBlock
              title={t("brews.planned.nutrients", "Nutrients")}
              rows={[
                {
                  label: t("nuteLabels.targetYAN", "Target YAN"),
                  value: `${fmtNumber(nutrients.targetYanPpm, 0)} ppm`
                },
                {
                  label: t("brews.planned.additions", "Additions"),
                  value: String(nutrients.numberOfAdditions)
                },
                ...nutrients.totals.map((row) => ({
                  label: getBrewItemLabel(t, row.label),
                  value: `${fmtNumber(row.total)} g total / ${fmtNumber(
                    row.perAddition
                  )} g each`
                }))
              ]}
            />
          ) : null}

          {stabilizers ? (
            <InfoBlock
              className={stabilizerSpansFull ? "md:col-span-2" : undefined}
              title={t("stabilizers.label", "Stabilizers")}
              rows={[
                {
                  label: t("type", "Type"),
                  value:
                    stabilizers.type === "kmeta"
                      ? t("kMeta", "K-Meta")
                      : t("naMeta", "Na-Meta")
                },
                {
                  label: t("pH", "pH"),
                  value: stabilizers.takingPh
                    ? stabilizers.phReading || "—"
                    : t("brews.planned.phNotTracked", "Not tracked")
                },
                {
                  label:
                    stabilizers.type === "kmeta"
                      ? t("kMeta", "K-Meta")
                      : t("naMeta", "Na-Meta"),
                  value: `${fmtNumber(stabilizers.sulfiteGrams, 3)} g ${t(
                    "accountPage.or",
                    "or"
                  )} ${fmtNumber(stabilizers.campdenTablets, 2)} ${t(
                    "campden",
                    "Campden Tablets"
                  )}`
                },
                {
                  label: t("sorbate", "Sorbate"),
                  value: `${fmtNumber(stabilizers.sorbateGrams)} g`
                }
              ]}
            />
          ) : null}
        </section>
      ) : null}

      {hasRecipe && (additiveList.length > 0 || secondaryList.length > 0) ? (
        <section className="grid gap-3 md:grid-cols-2">
          {additiveList.length > 0 ? (
            <AdditiveList
              t={t}
              title={t("brews.planned.additives", "Additives")}
              items={additiveList}
            />
          ) : null}

          {secondaryList.length > 0 ? (
            <IngredientList
              t={t}
              title={t(
                "brews.planned.secondaryIngredients",
                "Secondary ingredients"
              )}
              empty=""
              items={secondaryList}
            />
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

function IngredientList({
  t,
  title,
  empty,
  items
}: {
  t: StagePanelProps["t"];
  title: string;
  empty: string;
  items: ReturnType<typeof buildIngredientLines>;
}) {
  return (
    <div className="space-y-2">
      <div className="text-sm font-medium">{title}</div>

      {items.length ? (
        <ul className="space-y-1">
          {items.map((item) => (
            <li
              key={item.line.lineId}
              className={cn(
                "flex items-start justify-between gap-3",
                "rounded-md border border-border bg-background/40 px-3 py-2"
              )}
            >
              <div className="min-w-0">
                <div className="text-sm font-medium leading-tight line-clamp-1">
                  {getBrewItemLabel(t, item.name)}
                </div>
                {item.secondary ? (
                  <div className="mt-0.5 text-xs text-muted-foreground">
                    {t("brews.planned.altAmount", "Alt")}: {item.secondary}
                  </div>
                ) : null}
              </div>

              <div className="shrink-0 text-sm text-muted-foreground">
                {item.primary ?? "—"}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="text-sm text-muted-foreground">{empty}</div>
      )}
    </div>
  );
}

function AdditiveList({
  t,
  title,
  items
}: {
  t: StagePanelProps["t"];
  title: string;
  items: ReturnType<typeof buildAdditiveLines>;
}) {
  return (
    <div className="space-y-2">
      <div className="text-sm font-medium">{title}</div>
      <ul className="space-y-1">
        {items.map((item) => (
          <li
            key={item.line.lineId}
            className="flex items-start justify-between gap-3 rounded-md border border-border bg-background/40 px-3 py-2"
          >
            <div className="text-sm font-medium leading-tight">
              {getBrewItemLabel(t, item.name)}
            </div>
            <div className="shrink-0 text-sm text-muted-foreground">
              {item.amount ?? "—"}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function InfoBlock({
  className,
  icon,
  title,
  rows
}: {
  className?: string;
  icon?: React.ReactNode;
  title: string;
  rows: Array<{ label: string; value: React.ReactNode }>;
}) {
  return (
    <div
      className={cn(
        "rounded-md border border-border bg-background/40 p-3",
        className
      )}
    >
      <div className="flex items-center gap-2 text-sm font-medium">
        {icon}
        {title}
      </div>
      <dl className="mt-3 space-y-2">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex items-start justify-between gap-3 text-sm"
          >
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd className="text-right font-medium">{row.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
