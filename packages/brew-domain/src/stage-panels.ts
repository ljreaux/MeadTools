import { calculateRecipeStabilizerResults } from "@meadtools/core/derived";
import { calcABV } from "@meadtools/core/gravity";
import { parseNumber } from "@meadtools/core/numeric";
import type { NutrientKey } from "@meadtools/core/nutrients";

import type { BrewPackagingData } from "./entry-payload";
import { calculateGoFermFromYeastAmount, getNutrientRows, nutrientLabels } from "./planned-additions";
import type { AdditiveLine, IngredientLine, NoteLine } from "./recipe-snapshot";
import type { BrewLoggedAddition, BrewRecipeStageData } from "./recipe-stage";
import { getLoggedStabilizerAdditions, getStabilizerPlan, type StabilizerPlan } from "./stabilizer-plan";
import {
  getLatestTimestamp,
  hasVolumeRecordOnOrAfter,
  needsSupplementalStabilizers,
  type BrewTimelineEntry
} from "./stabilizer-volume";
import { loggedYeastAmountG } from "./yeast";

/**
 * What the brew tracker's stage panels show, shared by the
 * web panels and Mobile. Values are raw (numbers, recipe text, logged
 * entries); each client formats and translates them.
 */

/* ------------------------------ Recipe lines ------------------------------ */

export function formatRecipeAmount(value?: string, unit?: string) {
  const v = (value ?? "").trim();
  if (!v) return null;
  return unit ? `${v} ${unit}` : v;
}

/** An ingredient's name, its amount in the recipe's basis, and the other amount when it differs. */
export function ingredientDisplay(line: IngredientLine) {
  const name = (line.name ?? "").trim() || "—";
  const weight = formatRecipeAmount(line.amounts.weight.value, line.amounts.weight.unit);
  const volume = formatRecipeAmount(line.amounts.volume.value, line.amounts.volume.unit);
  const primary = line.amounts.basis === "volume" ? (volume ?? weight) : (weight ?? volume);
  const secondary =
    line.amounts.basis === "volume"
      ? weight && weight !== primary
        ? weight
        : null
      : volume && volume !== primary
        ? volume
        : null;

  return { name, primary, secondary };
}

/** Named ingredient lines with their display amounts. */
export function buildIngredientLines(lines: IngredientLine[], options: { secondaryOnly?: boolean } = {}) {
  return lines
    .filter((line) => !options.secondaryOnly || !line.secondary)
    .filter((line) => (line.name ?? "").trim().length > 0)
    .map((line) => ({ line, ...ingredientDisplay(line) }));
}

export function buildAdditiveLines(lines: AdditiveLine[]) {
  return lines
    .filter((line) => (line.name ?? "").trim().length > 0)
    .map((line) => ({
      line,
      name: line.name.trim(),
      amount: formatRecipeAmount(line.amount, line.unit)
    }));
}

export function getNoteText(note: NoteLine) {
  return (note.content ?? [])
    .map((part) => part.trim())
    .filter(Boolean)
    .join("\n");
}

export function buildNoteLines(notes: NoteLine[]) {
  return notes.map((note) => ({ note, text: getNoteText(note) })).filter((item) => item.text.length > 0);
}

function time(value?: string | null) {
  if (!value) return 0;
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

export function latestLoggedItem<T extends { datetime?: string | null; createdAt?: string | null }>(items?: T[]) {
  if (!items?.length) return null;
  return [...items].sort((a, b) => time(b.datetime ?? b.createdAt) - time(a.datetime ?? a.createdAt))[0];
}

/** A recipe line's planned amount as a number, in the unit of its basis. */
export function getIngredientAmount(line: IngredientLine) {
  const src = line.amounts.basis === "volume" ? line.amounts.volume : line.amounts.weight;
  const amount = Number(src.value);
  if (!Number.isFinite(amount)) return {};
  return { amount, unit: src.unit };
}

export function getAdditiveAmount(line: AdditiveLine) {
  const amount = Number(line.amount);
  if (!Number.isFinite(amount)) return {};
  return { amount, unit: line.unit };
}

/* ------------------------------ Planned stage ----------------------------- */

const NUTRIENT_KEYS: NutrientKey[] = ["fermO", "fermK", "dap", "other"];

/** Each planned nutrient's total and per-addition grams (only those with an amount). */
export function plannedNutrientTotals(plan: BrewRecipeStageData["planned"]["nutrientPlan"]) {
  if (!plan) return [];
  return NUTRIENT_KEYS.map((key) => ({
    key,
    label:
      key === "other" && plan.effectiveData.settings.other.name.trim()
        ? plan.effectiveData.settings.other.name.trim()
        : nutrientLabels[key],
    total: plan.derived.nutrientAdditions.totalGrams[key],
    perAddition: plan.derived.nutrientAdditions.perAddition[key]
  })).filter((row) => row.total > 0);
}

export type PlannedStageRecipe = Pick<
  BrewRecipeStageData["planned"],
  "primaryIngredients" | "secondaryIngredients" | "additives" | "yeast" | "nutrientPlan" | "stabilizerPlan"
> &
  Pick<BrewRecipeStageData, "snapshot">;

/** The Planned stage's grab list and prep summary. */
export function plannedStageSummary(recipe: PlannedStageRecipe, hasRecipeLinked: boolean) {
  const hasRecipe = hasRecipeLinked && Boolean(recipe.snapshot);
  const plan = recipe.nutrientPlan;
  const stabilizers = recipe.stabilizerPlan?.enabled ? recipe.stabilizerPlan : null;
  return {
    hasRecipe,
    primaryList: buildIngredientLines(recipe.primaryIngredients),
    secondaryList: buildIngredientLines(recipe.secondaryIngredients),
    additiveList: buildAdditiveLines(recipe.additives),
    yeast: recipe.yeast
      ? {
          name: [recipe.yeast.brand, recipe.yeast.strain].filter(Boolean).join(" "),
          plannedAmountG: recipe.yeast.plannedAmountG,
          goFermGrams: plan && plan.derived.goFerm.amount > 0 ? plan.derived.goFerm.amount : null,
          goFermWaterMl: plan && plan.derived.goFerm.water > 0 ? plan.derived.goFerm.water : null
        }
      : null,
    nutrients: plan
      ? {
          targetYanPpm: plan.derived.targetYanPpm,
          numberOfAdditions: plan.derived.numberOfAdditions,
          totals: plannedNutrientTotals(plan)
        }
      : null,
    stabilizers: stabilizers
      ? {
          type: stabilizers.type,
          phReading: stabilizers.takingPh ? stabilizers.phReading || null : null,
          takingPh: stabilizers.takingPh,
          sulfiteGrams: stabilizers.derived.sulfite,
          campdenTablets: stabilizers.derived.campden,
          sorbateGrams: stabilizers.derived.sorbate
        }
      : null
  };
}

/* ------------------------------ Primary stage ----------------------------- */

export type PrimaryStageRecipe = Pick<
  BrewRecipeStageData["planned"],
  "primaryIngredients" | "additives" | "primaryNotes" | "yeast" | "nutrientPlan"
> &
  Pick<BrewRecipeStageData, "actual" | "derived" | "recipeData">;

/** What the Primary panel asks the brewer to do next. */
export type PrimaryFocus = "pitch" | "nutrients" | "fg" | "transfer" | "ready";

/** Why nutrient additions cannot be logged yet. */
export type NutrientBlock = "needOg" | "needYeast" | "needGoFerm";

type LoggedAdditions = BrewRecipeStageData["actual"]["additions"];

function loggedNutrientAdditionForIndex(additions: LoggedAdditions, index: number) {
  return latestLoggedItem(
    additions.filter(
      (addition) =>
        addition.source === "recipe_nutrient" &&
        typeof addition.meta?.nutrientAdditionIndex === "number" &&
        addition.meta.nutrientAdditionIndex === index
    )
  );
}

type Component = { key: string; name: string; amount: number; unit: string };

function loggedNutrientComponents<T extends Component>(addition: BrewLoggedAddition | null, fallback: T[]): T[] {
  const components = addition?.meta?.components;
  if (!Array.isArray(components)) return fallback;
  return fallback.map((planned) => {
    const actual = components.find((component) => component?.key === planned.key);
    const amount = actual?.amount;
    return {
      ...planned,
      amount: typeof amount === "number" && Number.isFinite(amount) ? amount : planned.amount,
      unit: typeof actual?.unit === "string" && actual.unit ? actual.unit : planned.unit
    };
  });
}

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/**
 * The Primary panel's state: the focus and its pending steps, each planned
 * item with whether (and how) it was logged, and the Go-Ferm and nutrient
 * rules. `currentVolumeLiters` is the brew's recorded current volume.
 */
export function primaryStageState(recipe: PrimaryStageRecipe, currentVolumeLiters: number | null | undefined) {
  const { actual } = recipe;
  const primaryLines = buildIngredientLines(recipe.primaryIngredients, { secondaryOnly: true });
  const additiveLines = buildAdditiveLines(recipe.additives);
  const primaryNotes = buildNoteLines(recipe.primaryNotes);
  const nutrientRows = getNutrientRows({ nutrientPlan: recipe.nutrientPlan, actual });

  const loggedIngredientIds = new Set(actual.loggedRecipeIngredientIds);
  const loggedAdditiveIds = new Set(actual.loggedRecipeAdditiveIds);
  const loggedNoteIds = new Set(actual.loggedRecipePrimaryNoteIds);
  const loggedNutrientIndexes = new Set(actual.loggedNutrientAdditionIndexes);
  const missingIngredients = primaryLines.filter((line) => !loggedIngredientIds.has(String(line.line.lineId)));

  const recipeOg = recipe.derived?.gravity.ogPrimary ?? null;
  const suggestedOg = actual.suggestedOriginalGravity ?? recipeOg;
  const nutrientBasis = actual.nutrientBasis;
  const hasNutrientBasis = Boolean(nutrientBasis);
  const ogDiffersFromSuggestion = Boolean(
    nutrientBasis && finite(suggestedOg) && Math.abs(nutrientBasis.basis.chosenOg - suggestedOg) > 0.0005
  );
  const parsedFg = parseNumber(recipe.recipeData?.fg ?? "");
  const estimatedFg = Number.isFinite(parsedFg) && parsedFg > 0 ? parsedFg : null;
  const finalGravity = actual.finalGravity?.gravity ?? null;
  const fgOutsideEstimate =
    finite(finalGravity) && estimatedFg != null && Math.abs(finalGravity - estimatedFg) > 0.005;

  const nutrientDoneCount = actual.loggedNutrientAdditionCount ?? loggedNutrientIndexes.size;
  const hasRemainingNutrients = Object.values(actual.remainingNutrientGrams ?? {}).some(
    (amount) => finite(amount) && amount > 0.01
  );
  const goFerm = recipe.nutrientPlan?.derived.goFerm;
  const hasPlannedGoFerm = finite(goFerm?.amount) && goFerm.amount > 0;
  const hasLoggedGoFerm = Boolean(actual.goFermAddition);
  const hasLoggedOg = Boolean(actual.originalGravity);
  const hasLoggedYeast = Boolean(actual.yeastAddition);
  const hasLoggedFg = Boolean(actual.finalGravity);
  const hasCurrentVolume = finite(currentVolumeLiters) && currentVolumeLiters > 0;

  const nutrientBlock: NutrientBlock | null = !hasNutrientBasis
    ? "needOg"
    : !hasLoggedYeast
      ? "needYeast"
      : hasPlannedGoFerm && !hasLoggedGoFerm
        ? "needGoFerm"
        : null;

  const actualYeastAmountG = loggedYeastAmountG(actual.yeastAddition);
  const goFermType = recipe.nutrientPlan?.effectiveData.inputs.goFermType || "Go-Ferm";
  const fromPitch = calculateGoFermFromYeastAmount(goFermType, actualYeastAmountG);
  const loggedGoFerm = actual.goFermAddition;
  const loggedWater = finite(loggedGoFerm?.meta?.actualWaterAmount)
    ? loggedGoFerm.meta.actualWaterAmount
    : finite(loggedGoFerm?.meta?.plannedWaterAmount)
      ? loggedGoFerm.meta.plannedWaterAmount
      : null;

  const pitchPending = !hasNutrientBasis || !hasLoggedYeast || (hasPlannedGoFerm && !hasLoggedGoFerm);
  const nutrientsPending = !pitchPending && hasRemainingNutrients;
  const fgPending = !pitchPending && !nutrientsPending && !hasLoggedFg;
  const transferPending = !pitchPending && !nutrientsPending && !fgPending && !hasCurrentVolume;
  const focus: PrimaryFocus = pitchPending
    ? "pitch"
    : nutrientsPending
      ? "nutrients"
      : fgPending
        ? "fg"
        : transferPending
          ? "transfer"
          : "ready";

  const plannedAdditions = Math.max(0, Math.floor(recipe.nutrientPlan?.derived.numberOfAdditions || 0));

  return {
    focus,
    pitchPending,
    nutrientsPending,
    fgPending,
    transferPending,

    hasNutrientBasis,
    hasLoggedOg,
    hasLoggedYeast,
    hasLoggedGoFerm,
    hasLoggedFg,
    hasCurrentVolume,
    hasPlannedGoFerm,
    hasRemainingNutrients,
    nutrientBlock,

    /** The logged OG reading. */
    loggedOg: actual.originalGravity?.gravity ?? null,
    suggestedOg: finite(suggestedOg) ? suggestedOg : null,
    chosenOg: nutrientBasis?.basis.chosenOg ?? null,
    ogDiffersFromSuggestion,
    estimatedFg,
    finalGravity,
    fgOutsideEstimate,

    /** The recipe's volume after primary losses, when the recipe plans for losses. */
    plannedTransfer:
      recipe.recipeData?.lossAdjustment?.enabled && recipe.derived
        ? { liters: recipe.derived.volume.postLossPrimaryL, lossPercentage: recipe.derived.volume.lossPercentage }
        : null,

    yeast: {
      planned: recipe.yeast,
      logged: actual.yeastAddition,
      name: actual.yeastAddition?.name || [recipe.yeast?.brand, recipe.yeast?.strain].filter(Boolean).join(" "),
      amount: finite(actual.yeastAddition?.amount)
        ? { value: actual.yeastAddition.amount, unit: actual.yeastAddition.unit || "g" }
        : finite(recipe.yeast?.plannedAmountG)
          ? { value: recipe.yeast.plannedAmountG, unit: "g" }
          : null
    },

    goFerm: goFerm?.amount
      ? {
          type: goFermType,
          logged: loggedGoFerm,
          /** False when it was logged as not used. */
          used: loggedGoFerm?.meta?.goFermUsed !== false,
          /** Grams to log: from the actual pitch, else the recipe's plan. */
          amount: fromPitch?.amount ?? goFerm.amount,
          waterMl: fromPitch?.water ?? goFerm.water,
          loggedWaterMl: loggedWater
        }
      : null,

    ingredients: primaryLines.map((item) => {
      const id = String(item.line.lineId);
      const logged = latestLoggedItem(actual.additionsByRecipeIngredientId[id]);
      return {
        ...item,
        id,
        logged,
        isLogged: loggedIngredientIds.has(id),
        /** The recipe line's name; `name` is the logged name when there is one. */
        recipeName: item.name,
        name: logged?.name || item.name
      };
    }),
    missingIngredients,
    ingredientsDone: primaryLines.length - missingIngredients.length,

    additives: additiveLines.map((item) => {
      const id = String(item.line.lineId);
      const logged = latestLoggedItem(actual.additionsByRecipeAdditiveId[id]);
      return {
        ...item,
        id,
        logged,
        isLogged: loggedAdditiveIds.has(id),
        recipeName: item.name,
        name: logged?.name || item.name
      };
    }),
    additivesDone: additiveLines.filter((line) => loggedAdditiveIds.has(String(line.line.lineId))).length,

    nutrients: nutrientRows.map((row) => {
      const isLogged = row.index <= nutrientDoneCount;
      const logged = loggedNutrientAdditionForIndex(actual.additions, row.index);
      const components = isLogged ? loggedNutrientComponents(logged, row.components) : row.components;
      return {
        ...row,
        isLogged,
        logged,
        components,
        total: components.reduce((sum, item) => sum + item.amount, 0)
      };
    }),
    nutrientsDone: nutrientDoneCount,
    nextNutrient: nutrientRows.find((row) => row.index > nutrientDoneCount) ?? null,
    /** Some linked primary ingredients are unlogged, so planned amounts feed the nutrient plan. */
    nutrientsUsingPlannedIngredients: hasNutrientBasis && actual.missingActualPrimaryIngredientIds.length > 0,
    /** Every planned addition is logged but some nutrient amount is left. */
    nutrientsRemainingAfterPlan: nutrientDoneCount >= plannedAdditions && hasRemainingNutrients,

    notes: primaryNotes.map((item) => ({
      ...item,
      id: String(item.note.lineId),
      isLogged: loggedNoteIds.has(String(item.note.lineId))
    })),
    notesDone: primaryNotes.filter((item) => loggedNoteIds.has(String(item.note.lineId))).length
  };
}

export type PrimaryStageState = ReturnType<typeof primaryStageState>;

/* ----------------------------- Later stages ----------------------------- */

/** The brew fields the later stage panels read. Entries are the brew's timeline entries. */
export type StageBrew = {
  current_volume_liters: number | null;
  latest_gravity: number | null;
  effective_latest_gravity?: number | null;
  entries: Array<
    BrewTimelineEntry & {
      id: string;
      createdAt?: string | null;
      title?: string | null;
      note?: string | null;
      data?: unknown;
    }
  >;
};

function positiveVolume(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/** The newest entries first, by time and then by creation. */
function newestFirst<T extends { datetime?: string | null; createdAt?: string | null }>(items: T[]) {
  return [...items].sort((a, b) => time(b.datetime ?? b.createdAt) - time(a.datetime ?? a.createdAt));
}

export const SUPPLEMENTAL_GRAM_THRESHOLD = 0.01;
export const SUPPLEMENTAL_CAMPDEN_THRESHOLD = 0.01;
export const SUPPLEMENTAL_VOLUME_THRESHOLD_L = 0.04;

type StabilizerStageContext = Parameters<typeof getStabilizerPlan>[0];
type LoggedStabilizers = ReturnType<typeof getLoggedStabilizerAdditions>;

/** Stabilizers were logged (not as a supplement) and no volume was recorded at or after them. */
export function needsVolumeReadingAfterStabilizers(entries: BrewTimelineEntry[], additions: LoggedStabilizers) {
  const initial = additions.filter((addition) => addition.meta?.supplemental !== true);
  if (initial.length === 0) return false;
  const latest = getLatestTimestamp(initial);
  if (latest == null) return true;
  return !hasVolumeRecordOnOrAfter(entries, latest);
}

export type SupplementalStabilizerPlan = {
  required: ReturnType<typeof calculateRecipeStabilizerResults>;
  logged: { sorbate: number; sulfite: number; campden: number };
  additional: { sorbate: number; sulfite: number; campden: number };
  stabilizerType: "kmeta" | "nameta";
  sulfiteForm: "campden" | "powder";
};

/**
 * Extra sorbate and sulfite needed after logged secondary additions diluted
 * the brew past the volume the stabilizers were logged for, or null.
 */
export function getSupplementalStabilizerPlan(
  ctx: StabilizerStageContext,
  plan: StabilizerPlan | null
): SupplementalStabilizerPlan | null {
  if (!plan) return null;
  const additions = getLoggedStabilizerAdditions(ctx);
  if (additions.length === 0) return null;

  const latest = latestLoggedItem(additions);
  const latestSecondaryVolumeL = finite(latest?.meta?.secondaryVolumeLiters) ? latest.meta.secondaryVolumeLiters : null;
  const latestAdjustedTotalVolumeL = finite(latest?.meta?.adjustedTotalVolumeLiters)
    ? latest.meta.adjustedTotalVolumeLiters
    : null;
  if (
    !needsSupplementalStabilizers({
      currentSecondaryVolumeL: plan.secondaryVolumeL,
      currentAdjustedVolumeL: plan.adjustedTotalVolumeL,
      latestSecondaryVolumeL,
      latestAdjustedVolumeL: latestAdjustedTotalVolumeL,
      thresholdL: SUPPLEMENTAL_VOLUME_THRESHOLD_L
    })
  ) {
    return null;
  }

  const stabilizerType =
    latest?.meta?.stabilizerType === "nameta" || latest?.meta?.stabilizerType === "kmeta"
      ? latest.meta.stabilizerType
      : plan.stabilizerType;
  const sulfiteForm = latest?.meta?.sulfiteForm === "campden" ? "campden" : "powder";
  const ph = finite(latest?.meta?.ph) ? String(latest.meta.ph) : plan.defaultPh;
  const required = calculateRecipeStabilizerResults({
    addingStabilizers: true,
    phReading: ph,
    stabilizerType,
    totalVolumeL: plan.volumeL,
    abv: plan.abv
  });

  const logged = additions.reduce(
    (acc, addition) => {
      const kind = addition.meta?.stabilizerKind;
      const amount = finite(addition.amount) ? addition.amount : 0;
      const unit = addition.unit ?? "";
      if (kind === "sorbate") {
        acc.sorbate += amount;
      } else if (kind === "sulfite") {
        if (unit === "tablets" || addition.meta?.sulfiteForm === "campden") acc.campden += amount;
        else acc.sulfite += amount;
      }
      return acc;
    },
    { sorbate: 0, sulfite: 0, campden: 0 }
  );

  const additional = {
    sorbate: Math.max(0, required.sorbate - logged.sorbate),
    sulfite: Math.max(0, required.sulfite - logged.sulfite),
    campden: Math.max(0, required.campden - logged.campden)
  };
  const needsSorbate = additional.sorbate > SUPPLEMENTAL_GRAM_THRESHOLD;
  const needsSulfite =
    sulfiteForm === "campden"
      ? additional.campden > SUPPLEMENTAL_CAMPDEN_THRESHOLD
      : additional.sulfite > SUPPLEMENTAL_GRAM_THRESHOLD;
  if (!needsSorbate && !needsSulfite) return null;

  return { required, logged, additional, stabilizerType, sulfiteForm };
}

/** The additions the web's Log supplemental stabilizers saves (sorbate, then sulfite, each only when needed). */
export function supplementalStabilizerAdditions(
  supplemental: SupplementalStabilizerPlan,
  plan: StabilizerPlan,
  note: string
) {
  const campden = supplemental.sulfiteForm === "campden";
  const sulfiteName = campden
    ? "Campden tablets"
    : supplemental.stabilizerType === "kmeta"
      ? "Potassium metabisulfite"
      : "Sodium metabisulfite";
  const sulfiteAmount = campden ? supplemental.additional.campden : supplemental.additional.sulfite;
  const sulfiteUnit = campden ? "tablets" : "g";
  const common = {
    stage: "SECONDARY",
    stabilizer: true,
    supplemental: true,
    stabilizerType: supplemental.stabilizerType,
    volumeLiters: plan.volumeL,
    adjustedTotalVolumeLiters: plan.adjustedTotalVolumeL,
    secondaryVolumeLiters: plan.secondaryVolumeL,
    abv: plan.abv,
    dilutedAbv: plan.dilutedAbv
  };
  return [
    supplemental.additional.sorbate > SUPPLEMENTAL_GRAM_THRESHOLD
      ? {
          name: "Potassium sorbate",
          amount: supplemental.additional.sorbate,
          unit: "g",
          kind: "OTHER" as const,
          source: "manual" as const,
          note,
          meta: {
            stage: common.stage,
            stabilizer: true,
            supplemental: true,
            stabilizerKind: "sorbate",
            stabilizerType: common.stabilizerType,
            volumeLiters: common.volumeLiters,
            adjustedTotalVolumeLiters: common.adjustedTotalVolumeLiters,
            secondaryVolumeLiters: common.secondaryVolumeLiters,
            abv: common.abv,
            dilutedAbv: common.dilutedAbv,
            recalculatedRequiredAmount: supplemental.required.sorbate,
            priorLoggedAmount: supplemental.logged.sorbate,
            additionalAmount: supplemental.additional.sorbate,
            calculatedUnit: "g",
            plannedAmount: supplemental.additional.sorbate,
            plannedUnit: "g"
          }
        }
      : null,
    sulfiteAmount > (campden ? SUPPLEMENTAL_CAMPDEN_THRESHOLD : SUPPLEMENTAL_GRAM_THRESHOLD)
      ? {
          name: sulfiteName,
          amount: sulfiteAmount,
          unit: sulfiteUnit,
          kind: "OTHER" as const,
          source: "manual" as const,
          note,
          meta: {
            stage: common.stage,
            stabilizer: true,
            supplemental: true,
            stabilizerKind: "sulfite",
            sulfiteForm: supplemental.sulfiteForm,
            stabilizerType: common.stabilizerType,
            volumeLiters: common.volumeLiters,
            adjustedTotalVolumeLiters: common.adjustedTotalVolumeLiters,
            secondaryVolumeLiters: common.secondaryVolumeLiters,
            abv: common.abv,
            dilutedAbv: common.dilutedAbv,
            recalculatedRequiredAmount: campden ? supplemental.required.campden : supplemental.required.sulfite,
            priorLoggedAmount: campden ? supplemental.logged.campden : supplemental.logged.sulfite,
            additionalAmount: sulfiteAmount,
            calculatedUnit: sulfiteUnit,
            plannedAmount: sulfiteAmount,
            plannedUnit: sulfiteUnit,
            sulfiteAmount: supplemental.required.sulfite,
            sulfiteUnit: "g",
            campdenAmount: supplemental.required.campden,
            campdenUnit: "tablets"
          }
        }
      : null
  ].filter((input): input is NonNullable<typeof input> => input !== null);
}

export type SecondaryStageRecipe = Pick<
  BrewRecipeStageData["planned"],
  "secondaryIngredients" | "secondaryNotes" | "additives" | "stabilizerPlan"
> &
  Pick<BrewRecipeStageData, "actual" | "derived" | "recipeData">;

/** The Secondary panel's state: planned secondary items, stabilizers and the move to bulk aging. */
export function secondaryStageState(
  recipe: SecondaryStageRecipe,
  brew: StageBrew,
  formatPh: (ph: number) => string = String
) {
  const { actual } = recipe;
  const secondaryLines = buildIngredientLines(recipe.secondaryIngredients);
  const secondaryNotes = buildNoteLines(recipe.secondaryNotes);
  const additiveLines = buildAdditiveLines(recipe.additives);
  const loggedIngredientIds = new Set(actual.loggedRecipeIngredientIds);
  const loggedAdditiveIds = new Set(actual.loggedRecipeAdditiveIds);
  const loggedNoteIds = new Set(actual.loggedRecipeSecondaryNoteIds);
  const missingSecondary = secondaryLines.filter((line) => !loggedIngredientIds.has(String(line.line.lineId)));
  const missingAdditives = additiveLines.filter((line) => !loggedAdditiveIds.has(String(line.line.lineId)));

  const recipeBaseVolumeL = finite(recipe.derived?.volume.totalL) ? recipe.derived.volume.totalL : null;
  const hasCurrentVolume = positiveVolume(brew.current_volume_liters);
  const ctx = { brew: { current_volume_liters: brew.current_volume_liters, entries: brew.entries }, recipe };
  const stabilizerPlan = getStabilizerPlan(ctx, formatPh);
  const usesRecipeStabilizers = Boolean(recipe.stabilizerPlan?.enabled);
  const loggedStabilizers = getLoggedStabilizerAdditions(ctx);
  const hasLoggedStabilizers = loggedStabilizers.length > 0;

  return {
    hasCurrentVolume,
    readyForBulkAge: hasCurrentVolume,
    recipeBaseVolumeL,
    /** Suggestions can be scaled to the brew's current volume. */
    canScale: hasCurrentVolume && recipeBaseVolumeL != null && recipeBaseVolumeL > 0,

    stabilizerPlan,
    usesRecipeStabilizers,
    hasLoggedStabilizers,
    /** Log stabilizers is offered until the recipe's stabilizers are logged. */
    stabilizersPending: usesRecipeStabilizers && !hasLoggedStabilizers,
    needsVolumeReading: hasLoggedStabilizers && needsVolumeReadingAfterStabilizers(brew.entries, loggedStabilizers),
    supplemental:
      usesRecipeStabilizers && hasLoggedStabilizers ? getSupplementalStabilizerPlan(ctx, stabilizerPlan) : null,

    /** The recipe's bottling volume after secondary losses, when the recipe plans for them. */
    plannedBottling:
      recipe.recipeData?.lossAdjustment?.secondary?.enabled && recipe.derived
        ? { liters: recipe.derived.volume.bottlingL, unit: recipe.derived.volume.unit }
        : null,

    ingredients: secondaryLines.map((item) => {
      const id = String(item.line.lineId);
      const logged = latestLoggedItem(actual.additionsByRecipeIngredientId[id]);
      return { ...item, id, logged, isLogged: loggedIngredientIds.has(id), recipeName: item.name, name: logged?.name || item.name };
    }),
    missingIngredients: missingSecondary,
    ingredientsDone: secondaryLines.length - missingSecondary.length,
    additives: additiveLines.map((item) => {
      const id = String(item.line.lineId);
      const logged = latestLoggedItem(actual.additionsByRecipeAdditiveId[id]);
      return { ...item, id, logged, isLogged: loggedAdditiveIds.has(id), recipeName: item.name, name: logged?.name || item.name };
    }),
    missingAdditives,
    additivesDone: additiveLines.length - missingAdditives.length,
    notes: secondaryNotes.map((item) => ({
      ...item,
      id: String(item.note.lineId),
      isLogged: loggedNoteIds.has(String(item.note.lineId))
    })),
    notesDone: secondaryNotes.filter((item) => loggedNoteIds.has(String(item.note.lineId))).length
  };
}

export type SecondaryStageState = ReturnType<typeof secondaryStageState>;

/** The Bulk age panel's state: readings and the secondary items and additives still to log. */
export function bulkAgeStageState(
  recipe: Pick<BrewRecipeStageData["planned"], "secondaryIngredients" | "additives"> & Pick<BrewRecipeStageData, "actual">,
  brew: Pick<StageBrew, "current_volume_liters" | "latest_gravity">
) {
  const { actual } = recipe;
  const loggedIngredientIds = new Set(actual.loggedRecipeIngredientIds);
  const loggedAdditiveIds = new Set(actual.loggedRecipeAdditiveIds);
  const missingSecondary = buildIngredientLines(recipe.secondaryIngredients)
    .filter((item) => !loggedIngredientIds.has(String(item.line.lineId)))
    .map((item) => {
      const id = String(item.line.lineId);
      const logged = latestLoggedItem(actual.additionsByRecipeIngredientId[id]);
      return { ...item, id, logged, recipeName: item.name, name: logged?.name || item.name };
    });
  const missingAdditives = buildAdditiveLines(recipe.additives)
    .filter((item) => !loggedAdditiveIds.has(String(item.line.lineId)))
    .map((item) => {
      const id = String(item.line.lineId);
      const logged = latestLoggedItem(actual.additionsByRecipeAdditiveId[id]);
      return { ...item, id, logged, recipeName: item.name, name: logged?.name || item.name };
    });
  return {
    hasCurrentVolume: positiveVolume(brew.current_volume_liters),
    latestGravity: brew.latest_gravity,
    finalGravity: actual.finalGravity?.gravity ?? null,
    missingSecondary,
    missingAdditives,
    outstandingCount: missingSecondary.length + missingAdditives.length
  };
}

function packageCount(data?: Partial<BrewPackagingData> | null) {
  return (data?.bottleRows ?? []).reduce((sum, row) => sum + row.quantity, 0);
}

/** The newest packaging session and what it recorded. */
function latestPackagingOf(brew: Pick<StageBrew, "entries">) {
  const entry = latestLoggedItem(brew.entries.filter((item) => item.type === "PACKAGING")) ?? null;
  const data = (entry?.data ?? null) as Partial<BrewPackagingData> | null;
  return { entry, data, packageCount: packageCount(data) };
}

/** The Packaged panel's state: the saved packaging session and whether the brew can be completed. */
export function packagedStageState(brew: Pick<StageBrew, "current_volume_liters" | "entries">) {
  const packaging = latestPackagingOf(brew);
  const packagedVolumeL = packaging.data?.packagedVolumeLiters ?? null;
  // Before packaging is saved the panel shows the batch's current volume.
  const displayVolumeL = packagedVolumeL ?? brew.current_volume_liters;
  return {
    packaging: packaging.entry,
    packagingData: packaging.data,
    packageCount: packaging.packageCount,
    displayVolumeL,
    readyToComplete: Boolean(packaging.entry && displayVolumeL)
  };
}

/** The Complete panel's state: final numbers, the packaging recap and the most recent tastings or notes. */
export function completeStageState(
  recipe: Pick<BrewRecipeStageData, "actual">,
  brew: StageBrew
) {
  const { actual } = recipe;
  const packaging = latestPackagingOf(brew);
  const originalGravity = actual.originalGravity?.gravity ?? null;
  const finalGravity = actual.finalGravity?.gravity ?? null;
  const completion = newestFirst(
    brew.entries.filter(
      (entry) => entry.type === "STAGE_CHANGE" && (entry.data as { to?: unknown } | null)?.to === "COMPLETE"
    )
  )[0];
  const fallback = newestFirst(brew.entries)[0];
  const tastings = newestFirst(brew.entries.filter((entry) => entry.type === "TASTING"));
  return {
    completedAt:
      completion?.datetime ?? completion?.createdAt ?? fallback?.datetime ?? fallback?.createdAt ?? null,
    abv: finite(actual.currentAbv)
      ? actual.currentAbv
      : finite(originalGravity) && finite(finalGravity)
        ? calcABV(originalGravity, finalGravity)
        : null,
    packaging: packaging.entry,
    packagingData: packaging.data,
    packagedVolumeL: packaging.data?.packagedVolumeLiters ?? null,
    packageCount: packaging.packageCount,
    originalGravity,
    finalGravity,
    latestGravity: actual.latestGravity ?? brew.latest_gravity ?? brew.effective_latest_gravity ?? null,
    hasTastings: tastings.length > 0,
    /** Up to three recent tastings, or recent notes when there are none. */
    finalNotes: tastings.length
      ? tastings.slice(0, 3)
      : newestFirst(brew.entries.filter((entry) => entry.type === "NOTE")).slice(0, 3)
  };
}
