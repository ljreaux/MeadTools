import type { TFunction, i18n as I18n } from "i18next";
import lodash from "lodash";

import type { RecipeDerivedState, RecipeStabilizerResults } from "@meadtools/core/derived";
import { calcSb } from "@meadtools/core/gravity";
import { toCelsius } from "@meadtools/core/temperature";
import type { RecipeDataV2 } from "@meadtools/schemas";
import {
  calculateEffectiveNutrientData,
  calculateNutrientDerivedState,
  type NutrientData
} from "@meadtools/core/nutrients";
import {
  formatSgAsBrixDisplay,
  formatSgDisplay
} from "@/lib/utils/gravityFormatting";
import { normalizeNumberString, parseNumber } from "@/lib/utils/validateInput";
import { ORDER, type NutrientKey } from "@/types/nutrientData";

type RecipeState = {
  data: Pick<RecipeDataV2, "unitDefaults" | "ingredients" | "fg" | "additives" | "notes" | "lossAdjustment">;
  derived: RecipeDerivedState;
  stabilizers: RecipeStabilizerResults & {
    addingStabilizers: boolean;
    stabilizerType: RecipeDataV2["stabilizers"]["type"];
  };
};

type RecipePdfModelInput = {
  recipe: RecipeState;
  nutrientData: NutrientData;
  yeast?: {
    name: string;
    low_temp?: unknown;
    high_temp?: unknown;
    tolerance?: unknown;
  };
  title?: string;
  publicUsername?: string;
  t: TFunction;
  i18n: I18n;
};

type PdfIngredient = {
  id: string;
  name: string;
  weight: string;
  volume: string;
};

type PdfNote = {
  id: string;
  title: string;
  details: string;
};

type PdfAdditive = {
  id: string;
  name: string;
  amount: string;
};

type PdfVolumeSummary = {
  primary: { label: string; value: string };
  lost: { label: string; value: string };
  after: { label: string; value: string };
  caveat: string;
};

export type RecipePdfModel = {
  title: string;
  byline: string;
  overview: {
    totalVolume: string[];
    yeast: string[];
  };
  lossSummary: PdfVolumeSummary | null;
  bottlingSummary: PdfVolumeSummary | null;
  metrics: {
    key: string;
    label: string;
    values: string[];
  }[];
  nutrients: {
    protocol: string;
    numberOfAdditions: string;
    perAddition: string[];
    total: string[];
  };
  stabilizers: string[];
  remainingYan: string;
  primaryIngredients: PdfIngredient[];
  secondaryIngredients: PdfIngredient[];
  primaryNotes: PdfNote[];
  secondaryNotes: PdfNote[];
  additives: PdfAdditive[];
  showPageTwo: boolean;
  labels: {
    totalVolume: string;
    bottlingEstimate: string;
    yeast: string;
    nutrient: string;
    numberOfAdditions: string;
    amountPerAddition: string;
    total: string;
    stabilizers: string;
    remainingYan: string;
    primaryIngredients: string;
    secondaryIngredients: string;
    weight: string;
    volume: string;
    primaryNotes: string;
    secondaryNotes: string;
    details: string;
    additives: string;
    additiveAmount: string;
  };
};

type NumberFormatOptions = {
  minimum?: number;
  maximum?: number;
  fixed?: boolean;
  fallback?: string;
};

export function formatRecipePdfNumber(
  value: unknown,
  digits: number,
  locale?: string,
  options: NumberFormatOptions = {}
): string {
  const parsed =
    typeof value === "number" ? value : parseNumber(String(value ?? ""));

  if (!Number.isFinite(parsed)) return options.fallback ?? "—";

  const minimum = options.minimum ?? Number.NEGATIVE_INFINITY;
  const maximum = options.maximum ?? Number.POSITIVE_INFINITY;
  const bounded = Math.min(Math.max(parsed, minimum), maximum);

  return normalizeNumberString(bounded, digits, locale, options.fixed);
}

export function createRecipePdfModel({
  recipe,
  nutrientData,
  yeast,
  title,
  publicUsername,
  t,
  i18n
}: RecipePdfModelInput): RecipePdfModel {
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const unitDefaults = recipe.data.unitDefaults;
  // The PDF captures its first model before the provider syncs automatic fields.
  const effectiveNutrients = calculateEffectiveNutrientData(nutrientData);
  const derivedNutrients = calculateNutrientDerivedState(effectiveNutrients);
  const isMetric =
    unitDefaults.weight === "kg" ||
    unitDefaults.weight === "g" ||
    unitDefaults.volume === "L" ||
    unitDefaults.volume === "mL";

  const formatQuantity = (value: unknown, digits = 3) =>
    formatRecipePdfNumber(value, digits, locale, { minimum: 0 });
  const formatTransferVolume = (value: unknown) =>
    formatRecipePdfNumber(value, 3, locale, { minimum: 0, fixed: true });
  const formatDose = (value: unknown) => formatQuantity(value, 2);
  const formatGravity = (value: unknown) => {
    const parsed =
      typeof value === "number" ? value : parseNumber(String(value ?? ""));
    return formatSgDisplay(parsed, locale);
  };
  const formatBrix = (value: unknown) => {
    const parsed =
      typeof value === "number" ? value : parseNumber(String(value ?? ""));
    return formatSgAsBrixDisplay(parsed, t("BRIX"), locale);
  };

  const toTemperature = (fahrenheit?: unknown) => {
    const parsed =
      typeof fahrenheit === "number"
        ? fahrenheit
        : parseNumber(String(fahrenheit ?? ""));
    if (!Number.isFinite(parsed)) return undefined;
    return Math.round(isMetric ? toCelsius(parsed) : parsed);
  };

  const lowTemp = toTemperature(yeast?.low_temp);
  const highTemp = toTemperature(yeast?.high_temp);
  const temperatureRange =
    lowTemp != null && highTemp != null
      ? `${t("PDF.tempRange")} ${lowTemp}-${highTemp}°${isMetric ? "C" : "F"}`
      : "";

  const yeastName = yeast?.name ?? effectiveNutrients.selected.yeastStrain;
  const yeastBrand =
    effectiveNutrients.selected.yeastBrand &&
    effectiveNutrients.selected.yeastBrand !== "Other"
      ? effectiveNutrients.selected.yeastBrand
      : "";
  const yeastDescription = [yeastBrand, yeastName].filter(Boolean).join(" ");

  const goFermKeys: Record<string, string> = {
    "Go-Ferm": "nuteResults.gfTypes.gf",
    protect: "nuteResults.gfTypes.gfProtect",
    "sterol-flash": "nuteResults.gfTypes.gfSterol",
    none: "nuteResults.gfTypes.none"
  };
  const goFermType = effectiveNutrients.inputs.goFermType;
  const goFermLabel = t(goFermKeys[goFermType] ?? goFermType);

  const ingredientRows = (recipe.data.ingredients ?? [])
    .filter(
      (line) =>
        parseNumber(line.amounts.weight.value) > 0 ||
        parseNumber(line.amounts.volume.value) > 0
    )
    .map((line): PdfIngredient & { secondary: boolean } => {
      const translationKey = lodash.camelCase(line.name);
      const displayName = i18n.exists(translationKey)
        ? t(translationKey)
        : line.name;

      return {
        id: line.lineId,
        secondary: line.secondary,
        name: displayName,
        weight: `${formatQuantity(line.amounts.weight.value)} ${
          line.amounts.weight.unit
        }`,
        volume: `${formatQuantity(line.amounts.volume.value)} ${
          line.amounts.volume.unit
        }`
      };
    });

  const toNotes = (
    notes: typeof recipe.data.notes.primary
  ): PdfNote[] =>
    (notes ?? [])
      .filter((note) => note.content[0]?.trim() || note.content[1]?.trim())
      .map((note) => ({
        id: note.lineId,
        title: note.content[0]?.trim() ?? "",
        details: note.content[1]?.trim() ?? ""
      }));

  const additives = (recipe.data.additives ?? [])
    .filter(
      (additive) =>
        parseNumber(additive.amount) > 0 && additive.name.trim().length > 0
    )
    .map(
      (additive): PdfAdditive => ({
        id: additive.lineId,
        name: additive.name.trim(),
        amount: `${formatQuantity(additive.amount)} ${
          additive.unit !== "units" ? additive.unit : ""
        }`.trim()
      })
    );

  const enabledNutrients = effectiveNutrients.selected.selectedNutrients;
  const perAddition = derivedNutrients.nutrientAdditions.perAddition;
  const totalGrams = derivedNutrients.nutrientAdditions.totalGrams;
  const otherName =
    effectiveNutrients.settings.other?.name?.trim() || t("other.label");
  const nutrientSuffix: Record<NutrientKey, string> = {
    fermO: "g Fermaid O",
    fermK: "g Fermaid K",
    dap: "g DAP",
    other: `g ${otherName}`
  };
  const nutrientRows = ORDER.filter((key) => enabledNutrients[key]).map(
    (key) => ({
      per: `${formatDose(perAddition[key])}${nutrientSuffix[key]}`,
      total: `${formatDose(totalGrams[key])}${nutrientSuffix[key]}`
    })
  );

  const stabilizers = recipe.stabilizers.addingStabilizers
    ? [
        `${formatQuantity(recipe.stabilizers.sulfite)}g ${t(
          `PDF.${recipe.stabilizers.stabilizerType}`
        )} ${t("accountPage.or")} ${formatQuantity(
          recipe.stabilizers.campden
        )} ${t("campden")}`,
        `${formatQuantity(recipe.stabilizers.sorbate)}g ${t("PDF.ksorb")}`
      ]
    : [];

  const estimatedFg = parseNumber(recipe.data.fg);
  const estimatedOg = recipe.derived.ogPrimary;
  const backsweetenedFg = recipe.derived.backsweetenedFg;
  const primaryIngredients = ingredientRows.filter((line) => !line.secondary);
  const secondaryIngredients = ingredientRows.filter((line) => line.secondary);
  const primaryNotes = toNotes(recipe.data.notes?.primary ?? []);
  const secondaryNotes = toNotes(recipe.data.notes?.secondary ?? []);

  return {
    title: title?.trim() || t("PDF.pageTitle"),
    // Authors without a username, deactivated or deleted (#669) show as Anonymous.
    byline: t("byUser", { public_username: publicUsername?.trim() || t("anonymousAuthor") }),
    overview: {
      totalVolume: [
        `${formatQuantity(recipe.derived.totalVolume)} ${unitDefaults.volume}`,
        derivedNutrients.goFerm.amount > 0
          ? `${formatQuantity(
              derivedNutrients.goFerm.amount,
              2
            )}g ${goFermLabel} ${t("PDF.with")} ${formatQuantity(
              derivedNutrients.goFerm.water,
              2
            )}ml ${t("water")}`
          : ""
      ],
      yeast: [
        `${formatDose(effectiveNutrients.inputs.yeastAmountG || "0")}g ${t(
          "PDF.of"
        )} ${yeastDescription}`.trim(),
        temperatureRange
      ]
    },
    lossSummary: recipe.data.lossAdjustment?.enabled
      ? {
          primary: {
            label: t("recipeBuilder.loss.pdfPrimary"),
            value: `${formatTransferVolume(recipe.derived.primaryVolume)} ${unitDefaults.volume}`
          },
          lost: {
            label: t("recipeBuilder.loss.pdfLoss", {
              percentage: recipe.derived.lossPercentage
            }),
            value: t("recipeBuilder.loss.pdfLossValue", {
              volume: formatTransferVolume(
                recipe.derived.primaryVolume - recipe.derived.postLossPrimaryVolume
              ),
              unit: unitDefaults.volume
            })
          },
          after: {
            label: t("recipeBuilder.loss.pdfAfter"),
            value: `${formatTransferVolume(recipe.derived.postLossPrimaryVolume)} ${unitDefaults.volume}`
          },
          caveat: t("recipeBuilder.loss.pdfDisclaimer")
        }
      : null,
    bottlingSummary: recipe.data.lossAdjustment?.secondary?.enabled
      ? {
          primary: {
            label: t("recipeBuilder.loss.pdfBeforeBottling"),
            value: `${formatTransferVolume(recipe.derived.totalVolume)} ${unitDefaults.volume}`
          },
          lost: {
            label: t("recipeBuilder.loss.pdfSecondaryLoss", {
              percentage: recipe.derived.secondaryLossPercentage
            }),
            value: t("recipeBuilder.loss.pdfLossValue", {
              volume: formatTransferVolume(
                recipe.derived.totalVolume - recipe.derived.bottlingVolume
              ),
              unit: unitDefaults.volume
            })
          },
          after: {
            label: t("recipeBuilder.loss.pdfBottling"),
            value: `${formatTransferVolume(recipe.derived.bottlingVolume)} ${unitDefaults.volume}`
          },
          caveat: t("recipeBuilder.loss.pdfSecondaryDisclaimer")
        }
      : null,
    metrics: [
      {
        key: "estimated-og",
        label: t("PDF.estimatedOG"),
        values: [formatGravity(estimatedOg), formatBrix(estimatedOg)]
      },
      {
        key: "estimated-fg",
        label: t("PDF.estimatedFG"),
        values: [formatGravity(estimatedFg), formatBrix(estimatedFg)]
      },
      {
        key: "backsweetened-fg",
        label: t("recipeBuilder.resultsLabels.backFG"),
        values: [
          formatGravity(backsweetenedFg),
          formatBrix(backsweetenedFg)
        ]
      },
      {
        key: "tolerance",
        label: t("PDF.tolerance"),
        values: [
          yeast?.tolerance != null
            ? `${formatRecipePdfNumber(yeast.tolerance, 1, locale, {
                minimum: 0,
                maximum: 100
              })}%`
            : "—",
          `${t("PDF.sugarBreak")} ${formatGravity(calcSb(estimatedOg))}`
        ]
      },
      {
        key: "expected-abv",
        label: t("PDF.expectedABV"),
        values: [
          `${formatRecipePdfNumber(recipe.derived.abv, 2, locale, {
            minimum: 0,
            maximum: 100
          })}%`,
          `${formatRecipePdfNumber(recipe.derived.delle, 0, locale, {
            minimum: 0
          })} ${t("DU")}`
        ]
      }
    ],
    nutrients: {
      protocol: t(`nuteSchedules.${effectiveNutrients.selected.schedule}`),
      numberOfAdditions: formatRecipePdfNumber(
        effectiveNutrients.inputs.numberOfAdditions || "1",
        0,
        locale,
        { minimum: 1 }
      ),
      perAddition: nutrientRows.map((row) => row.per),
      total: nutrientRows.map((row) => row.total)
    },
    stabilizers,
    remainingYan: `${formatRecipePdfNumber(
      derivedNutrients.remainingYanPpm,
      0,
      locale,
      { minimum: 0 }
    )} PPM`,
    primaryIngredients,
    secondaryIngredients,
    primaryNotes,
    secondaryNotes,
    additives,
    showPageTwo:
      secondaryIngredients.length > 0 ||
      additives.length > 0 ||
      secondaryNotes.length > 0,
    labels: {
      totalVolume: t(
        recipe.data.lossAdjustment?.enabled ||
        recipe.data.lossAdjustment?.secondary?.enabled
          ? "PDF.estimatedTotalVolume"
          : "PDF.totalVolume"
      ),
      bottlingEstimate: t("recipeBuilder.loss.pdfBottlingEstimate"),
      yeast: t("PDF.yeast"),
      nutrient: t("PDF.nutrient"),
      numberOfAdditions: t("PDF.numberOfAdditions"),
      amountPerAddition: t("PDF.amount"),
      total: t("PDF.total"),
      stabilizers: t("PDF.stabilizers"),
      remainingYan: t("PDF.remaining"),
      primaryIngredients: t("PDF.primary"),
      secondaryIngredients: t("PDF.secondary"),
      weight: t("PDF.weight"),
      volume: t("PDF.volume"),
      primaryNotes: t("PDF.primaryNotes"),
      secondaryNotes: t("PDF.secondaryNotes"),
      details: t("PDF.details"),
      additives: t("PDF.additives"),
      additiveAmount: t("PDF.addAmount")
    }
  };
}
