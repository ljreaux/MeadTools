import { parseNumber } from "@meadtools/core/numeric";
import type { NutrientKey } from "@meadtools/core/nutrients";

import { calculateGoFermFromYeastAmount, getNutrientRows, nutrientLabels } from "./planned-additions";
import type { AdditiveLine, IngredientLine, NoteLine } from "./recipe-snapshot";
import type { BrewLoggedAddition, BrewRecipeStageData } from "./recipe-stage";
import { loggedYeastAmountG } from "./yeast";

/**
 * What the brew tracker's Planned and Primary stage panels show, shared by the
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
