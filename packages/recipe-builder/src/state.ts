import {
  calculateRecipeDerivedState,
  calculateRecipeStabilizerResults,
  type RecipeDerivedState,
  type RecipeStabilizerResults
} from "@meadtools/core/derived";
import { toSG } from "@meadtools/core/gravity";
import {
  estimatePrimaryLossPercentage,
  estimateSecondaryLossPercentage,
  isValidLossPercentage
} from "@meadtools/core/loss";
import { isValidNumber, parseNumber } from "@meadtools/core/numeric";
import {
  estimatePrimaryFruitYanOffset,
  initialNutrientData,
  type NutrientData
} from "@meadtools/core/nutrients";
import {
  HONEY_BRIX,
  KG_TO_WEIGHT,
  L_TO_VOLUME,
  VOLUME_TO_L,
  WEIGHT_TO_KG,
  calculateHoneyAndWaterL,
  calculateOriginalGravity,
  convertAdditiveAmount,
  dosageToAmount,
  fmt,
  inferAdditiveAmountDimFromUnit,
  isEffectivelyEmptyNumericInput,
  nextAdditiveAmountDimOnUnitChange,
  normalizeIngredientLine,
  shouldConvertAdditiveAmount
} from "@meadtools/core/recipe";
import {
  createBlankAdditiveLine,
  createBlankIngredientLine,
  createBlankNoteLine,
  createInitialRecipeData,
  type AdditiveCatalogItem,
  type AdditiveLine,
  type CreateLineId,
  type IngredientCatalogItem,
  type IngredientLine,
  type NoteLine,
  type Notes,
  type RecipeData,
  type RecipeLossAdjustment,
  type RecipeUnitDefaults,
  type StabilizerType,
  type Stabilizers,
  type VolumeUnit,
  type WeightUnit
} from "./types";

/* --------------------------------- State --------------------------------- */

/** The recipe fields the builder edits, and what `hydrate` accepts. */
export type RecipeBuilderData = Pick<
  RecipeData,
  | "unitDefaults"
  | "ingredients"
  | "fg"
  | "additives"
  | "notes"
  | "stabilizers"
  | "nutrients"
  | "lossAdjustment"
>;

export type RecipeBuilderState = {
  unitDefaults: RecipeUnitDefaults;
  ingredients: IngredientLine[];
  fg: string;
  additives: AdditiveLine[];
  notes: Notes;
  stabilizers: Stabilizers;
  nutrients: NutrientData;
  /** Loss inputs; an estimated percentage is resolved by the view. */
  lossInput: RecipeLossAdjustment;
  /** A saved estimated percentage, kept while the ingredients are unchanged. */
  savedEstimate: { ingredientSignature: string; percentage: number } | null;
  isDirty: boolean;
  /** The last hydrated payload (saved recipe views wait for it). */
  hydratedRecipeData: RecipeBuilderData | null;
};

export type RecipeBuilderDeps = {
  createLineId: CreateLineId;
};

const DEFAULT_LOSS_INPUT: RecipeLossAdjustment = {
  enabled: false,
  mode: "estimated",
  percentage: 0
};

/** A fresh builder, as the web builder starts before preferences load. */
export function createRecipeBuilderState(
  deps: RecipeBuilderDeps,
  defaults: RecipeUnitDefaults = { weight: "lb", volume: "gal" }
): RecipeBuilderState {
  const initial = createInitialRecipeData(deps.createLineId, defaults);
  return {
    unitDefaults: initial.unitDefaults,
    ingredients: initial.ingredients,
    fg: initial.fg,
    additives: initial.additives,
    notes: initial.notes,
    stabilizers: initial.stabilizers,
    nutrients: initialNutrientData(),
    lossInput: DEFAULT_LOSS_INPUT,
    savedEstimate: null,
    isDirty: false,
    hydratedRecipeData: null
  };
}

/* -------------------------------- Actions -------------------------------- */

type NoteGroup = keyof Notes;

export type RecipeBuilderAction =
  // meta
  | { type: "hydrate"; data: RecipeBuilderData }
  | { type: "reset"; unitDefaults: RecipeUnitDefaults }
  | { type: "markSaved" }
  | { type: "markDirty" }
  | { type: "setNutrients"; nutrients: NutrientData; silent?: boolean }
  /**
   * Updates the nutrients from the latest state: `update` receives the
   * nutrient values the recipe shows (`derived.nutrientValueForRecipe`), so an
   * update queued before an earlier edit still applies to current data.
   */
  | {
      type: "updateNutrients";
      update: (current: NutrientData) => NutrientData;
      silent?: boolean;
    }
  // ingredients
  | { type: "ingredient/add" }
  | { type: "ingredient/remove"; lineId: string }
  | { type: "ingredient/reorder"; ingredients: IngredientLine[] }
  | { type: "ingredient/setName"; lineId: string; name: string }
  | { type: "ingredient/selectCatalog"; lineId: string; item: IngredientCatalogItem }
  | { type: "ingredient/setBrix"; lineId: string; brix: string }
  | { type: "ingredient/setWeightValue"; lineId: string; value: string }
  | { type: "ingredient/setWeightUnit"; lineId: string; unit: WeightUnit }
  | { type: "ingredient/setVolumeValue"; lineId: string; value: string }
  | { type: "ingredient/setVolumeUnit"; lineId: string; unit: VolumeUnit }
  | { type: "ingredient/setSecondary"; lineId: string; secondary: boolean }
  | { type: "ingredient/fillToNext"; lineId: string }
  // recipe-wide edits
  | { type: "setFg"; fg: string }
  | { type: "setUnitDefaults"; unitDefaults: RecipeUnitDefaults }
  | { type: "setIngredientsToTarget"; og: number; volume: number }
  | { type: "adjustSecondaryToTargetBacksweetenedFg"; targetSg: number }
  | {
      type: "setPrimaryTargetsWithRatios";
      targetOg: number;
      targetVolume: number;
      ratios: { lineId: string; pct: number }[];
    }
  | { type: "scaleRecipe"; targetVolume: number; mode?: "total" | "primary" }
  // loss adjustment
  | { type: "loss/setEnabled"; enabled: boolean }
  | { type: "loss/setMode"; mode: "estimated" | "manual" }
  | { type: "loss/setManualPercentage"; percentage: number }
  | { type: "loss/setSecondaryEnabled"; enabled: boolean }
  | { type: "loss/setSecondaryPercentage"; percentage: number }
  // stabilizers
  | { type: "stabilizers/setAdding"; adding: boolean }
  | { type: "stabilizers/setTakingPh"; takingPh: boolean }
  | { type: "stabilizers/setPhReading"; phReading: string }
  | { type: "stabilizers/setType"; stabilizerType: StabilizerType }
  // additives
  | { type: "additive/add" }
  | { type: "additive/remove"; lineId: string }
  | { type: "additive/reorder"; additives: AdditiveLine[] }
  /** `catalogItem` is the catalog additive with this exact name, if any. */
  | {
      type: "additive/setName";
      lineId: string;
      name: string;
      catalogItem?: AdditiveCatalogItem;
    }
  | { type: "additive/setAmount"; lineId: string; amount: string }
  | { type: "additive/setUnit"; lineId: string; unit: string }
  // notes
  | { type: "note/add"; group: NoteGroup }
  | { type: "note/remove"; group: NoteGroup; lineId: string }
  | { type: "note/reorder"; group: NoteGroup; notes: NoteLine[] }
  | { type: "note/setText"; group: NoteGroup; lineId: string; text: string }
  | { type: "note/setDetails"; group: NoteGroup; lineId: string; details: string };

/* --------------------------------- View ---------------------------------- */

export type RecipeBuilderView = {
  /** The editable recipe, with the loss adjustment resolved. */
  data: RecipeBuilderData & {
    nutrients: NutrientData;
    lossAdjustment: RecipeLossAdjustment;
  };
  /** The same inputs as stored recipe data. */
  recipeData: RecipeData;
  derived: RecipeDerivedState;
  /** Estimated primary loss for these ingredients, or null when unknown. */
  estimatedLossPercentage: number | null;
  secondaryEstimatedPercentage: number | null;
  /** Blended SG of the secondary additions. */
  secondarySg: number;
  stabilizerResults: RecipeStabilizerResults;
  /** The fruit YAN offset the nutrient inputs follow (ppm, as a string). */
  defaultOffsetPpm: string;
  /** Changes when a change to the primary ingredients should reset the offset. */
  nutrientOffsetSignature: string;
};

const viewCache = new WeakMap<RecipeBuilderState, RecipeBuilderView>();

/** Everything the builder shows, calculated from the state (cached per state). */
export function selectRecipeBuilderView(
  state: RecipeBuilderState
): RecipeBuilderView {
  const cached = viewCache.get(state);
  if (cached) return cached;

  const ingredientSignature = JSON.stringify(state.ingredients);
  const estimatedLossPercentage = estimatePrimaryLossPercentage(
    state.ingredients.map(normalizeIngredientLine)
  );
  const { lossInput, savedEstimate } = state;
  const lossAdjustment: RecipeLossAdjustment = {
    ...lossInput,
    percentage:
      lossInput.mode === "estimated"
        ? savedEstimate?.ingredientSignature === ingredientSignature &&
          isValidLossPercentage(savedEstimate.percentage)
          ? savedEstimate.percentage
          : (estimatedLossPercentage ?? 0)
        : lossInput.percentage
  };

  const recipeData: RecipeData = {
    version: 2,
    unitDefaults: state.unitDefaults,
    ingredients: state.ingredients,
    fg: state.fg,
    additives: state.additives,
    stabilizers: state.stabilizers,
    notes: state.notes,
    nutrients: state.nutrients,
    lossAdjustment
  };
  const derived = calculateRecipeDerivedState(recipeData);
  const { normalized, primaryVolumeL, postLossPrimaryVolumeL } = derived;

  const view: RecipeBuilderView = {
    data: {
      unitDefaults: state.unitDefaults,
      ingredients: state.ingredients,
      fg: state.fg,
      additives: state.additives,
      notes: state.notes,
      stabilizers: state.stabilizers,
      nutrients: state.nutrients,
      lossAdjustment
    },
    recipeData,
    derived,
    estimatedLossPercentage,
    secondaryEstimatedPercentage: estimateSecondaryLossPercentage(
      normalized,
      postLossPrimaryVolumeL
    ),
    secondarySg: calculateOriginalGravity(derived.secondaryInputs),
    stabilizerResults: calculateRecipeStabilizerResults({
      addingStabilizers: state.stabilizers.adding,
      phReading: state.stabilizers.phReading,
      stabilizerType: state.stabilizers.type,
      totalVolumeL: derived.totalVolumeL,
      abv: derived.abv
    }),
    defaultOffsetPpm: String(
      estimatePrimaryFruitYanOffset(normalized, primaryVolumeL)
    ),
    // Only the fields that affect the primary-only offset default.
    nutrientOffsetSignature: normalized
      .filter((line) => !line.secondary)
      .map((line) => `${line.lineId}:${line.category}:${line.weightKg ?? 0}`)
      .join("|")
  };
  viewCache.set(state, view);
  return view;
}

/* -------------------------------- Reducer -------------------------------- */

/**
 * Applies one builder edit. Edits mark the recipe dirty unless noted; edits
 * whose input is invalid, or that cannot be applied, return the same state.
 * A change to the primary ingredients also resets the nutrient fruit offset to
 * its new default, silently (except when hydrating or resetting).
 */
export function applyRecipeBuilderAction(
  state: RecipeBuilderState,
  action: RecipeBuilderAction,
  deps: RecipeBuilderDeps
): RecipeBuilderState {
  const next = applyEdit(state, action, deps);
  if (next === state || action.type === "hydrate" || action.type === "reset") {
    return next;
  }
  return syncNutrientOffset(state, next);
}

function syncNutrientOffset(
  prev: RecipeBuilderState,
  next: RecipeBuilderState
): RecipeBuilderState {
  if (prev.ingredients === next.ingredients) return next;
  const before = selectRecipeBuilderView(prev);
  const after = selectRecipeBuilderView(next);
  if (
    before.nutrientOffsetSignature === after.nutrientOffsetSignature &&
    before.defaultOffsetPpm === after.defaultOffsetPpm
  ) {
    return next;
  }
  if (next.nutrients.inputs.offsetPpm === after.defaultOffsetPpm) return next;
  return {
    ...next,
    nutrients: {
      ...next.nutrients,
      inputs: { ...next.nutrients.inputs, offsetPpm: after.defaultOffsetPpm }
    }
  };
}

/** A user edit: applies the change and marks the recipe dirty. */
function edit(
  state: RecipeBuilderState,
  patch: Partial<RecipeBuilderState>
): RecipeBuilderState {
  return { ...state, ...patch, isDirty: true };
}

function updateLine(
  ingredients: IngredientLine[],
  lineId: string,
  updater: (line: IngredientLine) => IngredientLine
): IngredientLine[] {
  return ingredients.map((line) => (line.lineId === lineId ? updater(line) : line));
}

function updateNotes(
  notes: Notes,
  group: NoteGroup,
  updater: (lines: NoteLine[]) => NoteLine[]
): Notes {
  return { ...notes, [group]: updater(notes[group]) };
}

function withBrix(line: IngredientLine, brixStr: string): IngredientLine {
  const next = { ...line, brix: brixStr };
  if (brixStr === "") return next;

  const sg = toSG(parseNumber(brixStr));
  const hasVol = next.amounts.volume.value !== "";
  const hasWt = next.amounts.weight.value !== "";

  if (hasVol) {
    const volumeL =
      parseNumber(next.amounts.volume.value) * VOLUME_TO_L[next.amounts.volume.unit];
    const weightKg = volumeL * (sg || 0);
    const weightInUnit = weightKg * KG_TO_WEIGHT[next.amounts.weight.unit];
    return {
      ...next,
      amounts: {
        ...next.amounts,
        weight: { ...next.amounts.weight, value: fmt(weightInUnit) }
      }
    };
  }

  if (hasWt) {
    const weightKg =
      parseNumber(next.amounts.weight.value) * WEIGHT_TO_KG[next.amounts.weight.unit];
    const volumeL = sg ? weightKg / sg : 0;
    const volumeInUnit = volumeL * L_TO_VOLUME[next.amounts.volume.unit];
    return {
      ...next,
      amounts: {
        ...next.amounts,
        volume: { ...next.amounts.volume, value: fmt(volumeInUnit) }
      }
    };
  }

  return next;
}

function withWeightValue(line: IngredientLine, value: string): IngredientLine {
  if (value === "") {
    return {
      ...line,
      amounts: {
        ...line.amounts,
        basis: "weight",
        weight: { ...line.amounts.weight, value },
        volume: { ...line.amounts.volume, value: "" }
      }
    };
  }

  const sg = toSG(parseNumber(line.brix));
  const weightKg = parseNumber(value) * WEIGHT_TO_KG[line.amounts.weight.unit];
  const volumeL = sg ? weightKg / sg : 0;
  const volumeInUnit = volumeL * L_TO_VOLUME[line.amounts.volume.unit];

  return {
    ...line,
    amounts: {
      ...line.amounts,
      basis: "weight",
      weight: { ...line.amounts.weight, value },
      volume: { ...line.amounts.volume, value: fmt(volumeInUnit) }
    }
  };
}

function withVolumeValue(line: IngredientLine, value: string): IngredientLine {
  if (value === "") {
    return {
      ...line,
      amounts: {
        ...line.amounts,
        basis: "volume",
        volume: { ...line.amounts.volume, value },
        weight: { ...line.amounts.weight, value: "" }
      }
    };
  }

  const sg = toSG(parseNumber(line.brix));
  const volumeL = parseNumber(value) * VOLUME_TO_L[line.amounts.volume.unit];
  const weightKg = volumeL * (sg || 0);
  const weightInUnit = weightKg * KG_TO_WEIGHT[line.amounts.weight.unit];

  return {
    ...line,
    amounts: {
      ...line.amounts,
      basis: "volume",
      volume: { ...line.amounts.volume, value },
      weight: { ...line.amounts.weight, value: fmt(weightInUnit) }
    }
  };
}

function withWeightUnit(line: IngredientLine, nextUnit: WeightUnit): IngredientLine {
  const prevStr = line.amounts.weight.value;
  // Empty or placeholder: swap units without converting.
  if (isEffectivelyEmptyNumericInput(prevStr)) {
    return {
      ...line,
      amounts: { ...line.amounts, weight: { ...line.amounts.weight, unit: nextUnit } }
    };
  }
  const kg = parseNumber(prevStr) * WEIGHT_TO_KG[line.amounts.weight.unit];
  return {
    ...line,
    amounts: {
      ...line.amounts,
      weight: { ...line.amounts.weight, unit: nextUnit, value: fmt(kg * KG_TO_WEIGHT[nextUnit]) }
    }
  };
}

function withVolumeUnit(line: IngredientLine, nextUnit: VolumeUnit): IngredientLine {
  const prevStr = line.amounts.volume.value;
  // Empty or placeholder: swap units without converting.
  if (isEffectivelyEmptyNumericInput(prevStr)) {
    return {
      ...line,
      amounts: { ...line.amounts, volume: { ...line.amounts.volume, unit: nextUnit } }
    };
  }
  const liters = parseNumber(prevStr) * VOLUME_TO_L[line.amounts.volume.unit];
  return {
    ...line,
    amounts: {
      ...line.amounts,
      volume: { ...line.amounts.volume, unit: nextUnit, value: fmt(liters * L_TO_VOLUME[nextUnit]) }
    }
  };
}

/** A custom line sized by volume in the recipe's default units. */
function sizedLine(
  deps: RecipeBuilderDeps,
  unitDefaults: RecipeUnitDefaults,
  args: {
    name: string;
    category: string;
    brix: string;
    secondary: boolean;
    volumeL: number;
    sg: number;
  }
): IngredientLine {
  const volInGlobal = args.volumeL * L_TO_VOLUME[unitDefaults.volume];
  const weightInGlobal = args.volumeL * args.sg * KG_TO_WEIGHT[unitDefaults.weight];
  return createBlankIngredientLine(deps.createLineId, unitDefaults, {
    name: args.name,
    category: args.category,
    brix: args.brix,
    ref: { kind: "custom" },
    secondary: args.secondary,
    amounts: {
      basis: "volume",
      volume: { value: fmt(volInGlobal), unit: unitDefaults.volume },
      weight: { value: fmt(weightInGlobal), unit: unitDefaults.weight }
    }
  });
}

function applyEdit(
  state: RecipeBuilderState,
  action: RecipeBuilderAction,
  deps: RecipeBuilderDeps
): RecipeBuilderState {
  switch (action.type) {
    /* ------------------------------ meta ------------------------------ */
    case "hydrate": {
      const { data } = action;
      return {
        unitDefaults: data.unitDefaults,
        ingredients: data.ingredients,
        fg: data.fg,
        additives: data.additives,
        notes: data.notes,
        stabilizers: { ...data.stabilizers },
        nutrients: data.nutrients ?? initialNutrientData(),
        lossInput: data.lossAdjustment ?? DEFAULT_LOSS_INPUT,
        savedEstimate:
          data.lossAdjustment?.mode === "estimated"
            ? {
                ingredientSignature: JSON.stringify(data.ingredients),
                percentage: data.lossAdjustment.percentage
              }
            : null,
        isDirty: false,
        hydratedRecipeData: data
      };
    }
    case "reset":
      return createRecipeBuilderState(deps, action.unitDefaults);
    case "markSaved":
      return state.isDirty ? { ...state, isDirty: false } : state;
    case "markDirty":
      return state.isDirty ? state : { ...state, isDirty: true };
    case "setNutrients":
      return action.silent
        ? { ...state, nutrients: action.nutrients }
        : edit(state, { nutrients: action.nutrients });
    case "updateNutrients": {
      const current = selectRecipeBuilderView(state).derived.nutrientValueForRecipe;
      const nutrients = action.update(current);
      return action.silent ? { ...state, nutrients } : edit(state, { nutrients });
    }

    /* --------------------------- ingredients --------------------------- */
    case "ingredient/add":
      return edit(state, {
        ingredients: [
          ...state.ingredients,
          createBlankIngredientLine(deps.createLineId, state.unitDefaults, {
            name: "Honey",
            brix: "79.6",
            category: "sugar"
          })
        ]
      });
    case "ingredient/remove":
      return edit(state, {
        ingredients: state.ingredients.filter((line) => line.lineId !== action.lineId)
      });
    case "ingredient/reorder":
      return edit(state, { ingredients: action.ingredients });
    case "ingredient/setName":
      return edit(state, {
        ingredients: updateLine(state.ingredients, action.lineId, (line) => ({
          ...line,
          name: action.name,
          ref: { kind: "custom" }
        }))
      });
    case "ingredient/selectCatalog": {
      const { item } = action;
      return edit(state, {
        ingredients: updateLine(state.ingredients, action.lineId, (line) => {
          const brix = parseNumber(item.sugar_content);
          return {
            ...line,
            name: item.name,
            ref: { kind: "catalog", ingredientId: item.id },
            category: item.category || line.category,
            brix: Number.isFinite(brix) ? brix.toFixed(2) : line.brix
          };
        })
      });
    }
    case "ingredient/setBrix":
      if (!isValidNumber(action.brix)) return state;
      return edit(state, {
        ingredients: updateLine(state.ingredients, action.lineId, (line) =>
          withBrix(line, action.brix)
        )
      });
    case "ingredient/setWeightValue":
      if (!isValidNumber(action.value)) return state;
      return edit(state, {
        ingredients: updateLine(state.ingredients, action.lineId, (line) =>
          withWeightValue(line, action.value)
        )
      });
    case "ingredient/setWeightUnit":
      return edit(state, {
        ingredients: updateLine(state.ingredients, action.lineId, (line) =>
          withWeightUnit(line, action.unit)
        )
      });
    case "ingredient/setVolumeValue":
      if (!isValidNumber(action.value)) return state;
      return edit(state, {
        ingredients: updateLine(state.ingredients, action.lineId, (line) =>
          withVolumeValue(line, action.value)
        )
      });
    case "ingredient/setVolumeUnit":
      return edit(state, {
        ingredients: updateLine(state.ingredients, action.lineId, (line) =>
          withVolumeUnit(line, action.unit)
        )
      });
    case "ingredient/setSecondary":
      return edit(state, {
        ingredients: updateLine(state.ingredients, action.lineId, (line) => ({
          ...line,
          secondary: action.secondary
        }))
      });
    case "ingredient/fillToNext": {
      const line = state.ingredients.find((l) => l.lineId === action.lineId);
      if (!line) return state;
      const { derived } = selectRecipeBuilderView(state);

      const lineVolL =
        parseNumber(line.amounts.volume.value) * VOLUME_TO_L[line.amounts.volume.unit];
      // Round the primary-only or total volume, whichever group this line is in.
      const groupTotalL = line.secondary ? derived.totalVolumeL : derived.primaryVolumeL;

      // Round the group up to the next whole unit in the recipe's volume unit.
      const globalUnit = state.unitDefaults.volume;
      const targetGlobal = Math.ceil(groupTotalL * L_TO_VOLUME[globalUnit]);
      const targetGroupL = targetGlobal * VOLUME_TO_L[globalUnit];

      // This line's volume that reaches the target with the others unchanged.
      const desiredLineVolL = targetGroupL - (groupTotalL - lineVolL);
      if (!Number.isFinite(desiredLineVolL) || desiredLineVolL <= lineVolL) {
        return state;
      }

      const nextVolStr = fmt(desiredLineVolL * L_TO_VOLUME[line.amounts.volume.unit]);
      if (!isValidNumber(nextVolStr)) {
        // The web builder still marked the line volume-driven here.
        return edit(state, {
          ingredients: updateLine(state.ingredients, action.lineId, (l) => ({
            ...l,
            amounts: { ...l.amounts, basis: "volume" }
          }))
        });
      }
      return edit(state, {
        ingredients: updateLine(state.ingredients, action.lineId, (l) =>
          withVolumeValue(l, nextVolStr)
        )
      });
    }

    /* ------------------------- recipe-wide edits ------------------------- */
    case "setFg":
      if (!isValidNumber(action.fg)) return state;
      return edit(state, { fg: action.fg });
    case "setUnitDefaults": {
      const next = action.unitDefaults;
      return edit(state, {
        unitDefaults: next,
        ingredients: state.ingredients.map((line) => {
          const weightEmpty = isEffectivelyEmptyNumericInput(line.amounts.weight.value);
          const volumeEmpty = isEffectivelyEmptyNumericInput(line.amounts.volume.value);
          if (!weightEmpty && !volumeEmpty) return line;
          return {
            ...line,
            amounts: {
              ...line.amounts,
              weight: weightEmpty
                ? { ...line.amounts.weight, unit: next.weight }
                : line.amounts.weight,
              volume: volumeEmpty
                ? { ...line.amounts.volume, unit: next.volume }
                : line.amounts.volume
            }
          };
        })
      });
    }
    case "setIngredientsToTarget": {
      const { unitDefaults } = state;
      const totalVolumeL = action.volume * VOLUME_TO_L[unitDefaults.volume];
      const { honeyL, waterL } = calculateHoneyAndWaterL(action.og, totalVolumeL);
      const waterLine = sizedLine(deps, unitDefaults, {
        name: "Water",
        category: "water",
        brix: "0.00",
        secondary: false,
        volumeL: waterL,
        sg: toSG(0)
      });
      const honeyLine = sizedLine(deps, unitDefaults, {
        name: "Honey",
        category: "sugar",
        brix: HONEY_BRIX.toFixed(2),
        secondary: false,
        volumeL: honeyL,
        sg: toSG(HONEY_BRIX)
      });
      return edit(state, { ingredients: [waterLine, honeyLine] });
    }
    case "adjustSecondaryToTargetBacksweetenedFg":
      return adjustSecondaryToTarget(state, action.targetSg, deps);
    case "setPrimaryTargetsWithRatios":
      return setPrimaryTargetsWithRatios(state, action, deps);
    case "scaleRecipe": {
      if (!Number.isFinite(action.targetVolume) || action.targetVolume <= 0) {
        return state;
      }
      const { derived } = selectRecipeBuilderView(state);
      const currentBase =
        (action.mode ?? "total") === "primary" ? derived.primaryVolume : derived.totalVolume;
      if (!Number.isFinite(currentBase) || currentBase <= 0) return state;

      const scale = action.targetVolume / currentBase;
      return edit(state, {
        ingredients: state.ingredients.map((line) => ({
          ...line,
          amounts: {
            ...line.amounts,
            weight: {
              ...line.amounts.weight,
              value: fmt(parseNumber(line.amounts.weight.value) * scale)
            },
            volume: {
              ...line.amounts.volume,
              value: fmt(parseNumber(line.amounts.volume.value) * scale)
            }
          }
        })),
        additives: state.additives.map((line) => ({
          ...line,
          amount: fmt(parseNumber(line.amount) * scale)
        }))
      });
    }

    /* -------------------------- loss adjustment -------------------------- */
    case "loss/setEnabled":
      return edit(state, { lossInput: { ...state.lossInput, enabled: action.enabled } });
    case "loss/setMode": {
      const effective = selectRecipeBuilderView(state).data.lossAdjustment.percentage;
      return edit(state, {
        savedEstimate: action.mode === "estimated" ? null : state.savedEstimate,
        lossInput: {
          ...state.lossInput,
          mode: action.mode,
          percentage: action.mode === "manual" ? effective : state.lossInput.percentage
        }
      });
    }
    case "loss/setManualPercentage":
      if (!isValidLossPercentage(action.percentage)) return state;
      return edit(state, {
        lossInput: { ...state.lossInput, mode: "manual", percentage: action.percentage }
      });
    case "loss/setSecondaryEnabled":
      return edit(state, {
        lossInput: {
          ...state.lossInput,
          secondary: {
            enabled: action.enabled,
            percentage: state.lossInput.secondary?.percentage ?? 0
          }
        }
      });
    case "loss/setSecondaryPercentage":
      if (!isValidLossPercentage(action.percentage)) return state;
      return edit(state, {
        lossInput: {
          ...state.lossInput,
          secondary: { enabled: true, percentage: action.percentage }
        }
      });

    /* ---------------------------- stabilizers ---------------------------- */
    case "stabilizers/setAdding":
      return edit(state, { stabilizers: { ...state.stabilizers, adding: action.adding } });
    case "stabilizers/setTakingPh":
      return edit(state, {
        stabilizers: {
          ...state.stabilizers,
          takingPh: action.takingPh,
          // Turning pH tracking off restores the default reading.
          phReading: action.takingPh ? state.stabilizers.phReading : "3.6"
        }
      });
    case "stabilizers/setPhReading":
      if (!isValidNumber(action.phReading)) return state;
      return edit(state, {
        stabilizers: { ...state.stabilizers, phReading: action.phReading }
      });
    case "stabilizers/setType":
      return edit(state, {
        stabilizers: { ...state.stabilizers, type: action.stabilizerType }
      });

    /* ----------------------------- additives ----------------------------- */
    case "additive/add":
      return edit(state, {
        additives: [...state.additives, createBlankAdditiveLine(deps.createLineId)]
      });
    case "additive/remove":
      return edit(state, {
        additives: state.additives.filter((line) => line.lineId !== action.lineId)
      });
    case "additive/reorder":
      return edit(state, { additives: action.additives });
    case "additive/setName": {
      const found = action.catalogItem;
      if (!found) {
        // Custom text: only the name changes.
        return edit(state, {
          additives: state.additives.map((line) =>
            line.lineId === action.lineId ? { ...line, name: action.name } : line
          )
        });
      }
      // Catalog pick: overwrite unit and amount from the catalog dosage.
      // Catalog rows may carry the dosage as a number despite the type.
      const rawDosage: unknown = found.dosage;
      const dosage =
        typeof rawDosage === "number" ? rawDosage : parseNumber(String(rawDosage));
      const amount = dosageToAmount({
        dosage,
        totalVolumeL: selectRecipeBuilderView(state).derived.totalVolumeL
      });
      return edit(state, {
        additives: state.additives.map((line) =>
          line.lineId === action.lineId
            ? {
                ...line,
                name: found.name,
                unit: found.unit,
                amount,
                // A catalog amount is trusted for unit conversions again.
                amountTouched: false,
                amountDim: inferAdditiveAmountDimFromUnit(found.unit)
              }
            : line
        )
      });
    }
    case "additive/setAmount":
      if (!isValidNumber(action.amount)) return state;
      return edit(state, {
        additives: state.additives.map((line) =>
          line.lineId === action.lineId
            ? {
                ...line,
                amount: action.amount,
                // Typed by the user: trust conversions within this unit's dimension.
                amountTouched: true,
                amountDim: inferAdditiveAmountDimFromUnit(line.unit)
              }
            : line
        )
      });
    case "additive/setUnit":
      return edit(state, {
        additives: state.additives.map((line) => {
          if (line.lineId !== action.lineId) return line;
          const fromUnit = line.unit;
          const toUnit = action.unit;
          const doConvert = shouldConvertAdditiveAmount({
            amountStr: line.amount,
            fromUnit,
            toUnit,
            amountTouched: line.amountTouched,
            amountDim: line.amountDim
          });
          return {
            ...line,
            unit: toUnit,
            amount: doConvert
              ? convertAdditiveAmount({ amountStr: line.amount, fromUnit, toUnit })
              : line.amount,
            // amountTouched is kept: a typed amount stays typed. An auto-filled
            // amount that crosses dimensions becomes "unknown" and is not
            // converted again until the user types or picks a catalog item.
            amountDim: nextAdditiveAmountDimOnUnitChange({
              fromUnit,
              toUnit,
              prevAmountDim: line.amountDim
            })
          };
        })
      });

    /* ------------------------------- notes ------------------------------- */
    case "note/add":
      return edit(state, {
        notes: updateNotes(state.notes, action.group, (lines) => [
          ...lines,
          createBlankNoteLine(deps.createLineId)
        ])
      });
    case "note/remove":
      return edit(state, {
        notes: updateNotes(state.notes, action.group, (lines) =>
          lines.filter((n) => n.lineId !== action.lineId)
        )
      });
    case "note/reorder":
      return edit(state, {
        notes: updateNotes(state.notes, action.group, () => action.notes)
      });
    case "note/setText":
      return edit(state, {
        notes: updateNotes(state.notes, action.group, (lines) =>
          lines.map((n) =>
            n.lineId === action.lineId ? { ...n, content: [action.text, n.content[1]] } : n
          )
        )
      });
    case "note/setDetails":
      return edit(state, {
        notes: updateNotes(state.notes, action.group, (lines) =>
          lines.map((n) =>
            n.lineId === action.lineId ? { ...n, content: [n.content[0], action.details] } : n
          )
        )
      });
  }
}

/** Sizes the secondary additions so the backsweetened gravity reaches `targetSg`. */
function adjustSecondaryToTarget(
  state: RecipeBuilderState,
  targetSg: number,
  deps: RecipeBuilderDeps
): RecipeBuilderState {
  const { derived, secondarySg } = selectRecipeBuilderView(state);
  const fgSg = parseNumber(state.fg);
  const P = derived.postLossPrimaryVolumeL; // fermented liters after primary transfer
  const S0 = derived.secondaryVolumeL;

  if (!Number.isFinite(targetSg)) return state;
  if (!Number.isFinite(fgSg) || !Number.isFinite(P) || !Number.isFinite(S0)) return state;

  // No secondary yet: add a secondary honey line sized to the required volume.
  if (S0 <= 0) {
    const honeySg = toSG(HONEY_BRIX);
    const denom = targetSg - honeySg;
    if (Math.abs(denom) < 1e-6) return state;

    const S = (P * (fgSg - targetSg)) / denom;
    if (!Number.isFinite(S) || S <= 0) return state;

    const honeyLine = sizedLine(deps, state.unitDefaults, {
      name: "Honey",
      category: "sugar",
      brix: HONEY_BRIX.toFixed(2),
      secondary: true,
      volumeL: S,
      sg: honeySg
    });
    return edit(state, { ingredients: [...state.ingredients, honeyLine] });
  }

  // Existing secondary additions: scale them as a group.
  if (!Number.isFinite(secondarySg)) return state;
  const denom = targetSg - secondarySg;
  if (Math.abs(denom) < 1e-6) return state;

  const S = (P * (fgSg - targetSg)) / denom;
  if (!Number.isFinite(S) || S < 0) return state;

  const scale = S / S0;
  if (!Number.isFinite(scale)) return state;

  return edit(state, {
    ingredients: state.ingredients.map((line) => {
      if (!line.secondary) return line;
      const wStr = line.amounts.weight.value;
      const vStr = line.amounts.volume.value;
      return {
        ...line,
        amounts: {
          ...line.amounts,
          weight: {
            ...line.amounts.weight,
            value: isEffectivelyEmptyNumericInput(wStr) ? wStr : fmt(parseNumber(wStr) * scale)
          },
          volume: {
            ...line.amounts.volume,
            value: isEffectivelyEmptyNumericInput(vStr) ? vStr : fmt(parseNumber(vStr) * scale)
          }
        }
      };
    })
  });
}

/**
 * Sizes the primary fermentables by their share of gravity points to reach
 * `targetOg` at `targetVolume` (recipe volume unit), filling the rest with water.
 */
function setPrimaryTargetsWithRatios(
  state: RecipeBuilderState,
  args: { targetOg: number; targetVolume: number; ratios: { lineId: string; pct: number }[] },
  deps: RecipeBuilderDeps
): RecipeBuilderState {
  const { targetOg, targetVolume, ratios } = args;
  const { ingredients, unitDefaults } = state;
  if (!Number.isFinite(targetOg) || targetOg <= 1) return state;
  if (!Number.isFinite(targetVolume) || targetVolume <= 0) return state;

  const VtargetL = targetVolume * VOLUME_TO_L[unitDefaults.volume];
  if (!Number.isFinite(VtargetL) || VtargetL <= 0) return state;

  // Only primary, non-water lines.
  const primaryFermentables = ingredients.filter(
    (l) => !l.secondary && l.category !== "water"
  );
  if (primaryFermentables.length === 0) return state;

  const pctSum = ratios.reduce((s, r) => s + (Number.isFinite(r.pct) ? r.pct : 0), 0);
  if (!Number.isFinite(pctSum) || pctSum <= 0) return state;
  const ratioMap = new Map<string, number>();
  ratios.forEach((r) => ratioMap.set(r.lineId, r.pct / pctSum)); // normalize defensively

  // Total gravity points needed.
  const GP_TARGET = (targetOg - 1) * 1000 * VtargetL;
  if (!Number.isFinite(GP_TARGET) || GP_TARGET <= 0) return state;

  const solved = primaryFermentables.map((line) => {
    const sg = toSG(parseNumber(line.brix));
    return {
      lineId: line.lineId,
      sg,
      ratio: ratioMap.get(line.lineId) ?? 0,
      gpPerL: (sg - 1) * 1000
    };
  });
  if (
    solved.some(
      (x) => !Number.isFinite(x.sg) || x.sg <= 1 || !Number.isFinite(x.gpPerL) || x.gpPerL <= 0
    )
  ) {
    return state;
  }

  const fermentableVolumesL = solved.map((x) => ({
    lineId: x.lineId,
    vL: (GP_TARGET * x.ratio) / x.gpPerL,
    sg: x.sg
  }));
  const fermentableSumL = fermentableVolumesL.reduce((s, x) => s + x.vL, 0);
  if (!Number.isFinite(fermentableSumL) || fermentableSumL <= 0) return state;

  // Water fills the rest; a negative amount means the target can't be met
  // with these ratios and gravities.
  const waterL = VtargetL - fermentableSumL;
  if (waterL < -1e-6) return state;

  const existingWater = ingredients.find((l) => !l.secondary && l.category === "water");

  const next = ingredients.map((line): IngredientLine => {
    const solvedLine = fermentableVolumesL.find((x) => x.lineId === line.lineId);
    if (solvedLine) {
      return {
        ...line,
        amounts: {
          ...line.amounts,
          basis: "volume",
          volume: {
            ...line.amounts.volume,
            value: fmt(solvedLine.vL * L_TO_VOLUME[line.amounts.volume.unit])
          },
          weight: {
            ...line.amounts.weight,
            value: fmt(solvedLine.vL * solvedLine.sg * KG_TO_WEIGHT[line.amounts.weight.unit])
          }
        }
      };
    }

    if (!line.secondary && line.category === "water") {
      return {
        ...line,
        amounts: {
          ...line.amounts,
          basis: "volume",
          volume: {
            ...line.amounts.volume,
            value: fmt(waterL * L_TO_VOLUME[unitDefaults.volume]),
            unit: unitDefaults.volume
          },
          weight: {
            ...line.amounts.weight,
            value: fmt(waterL * toSG(0) * KG_TO_WEIGHT[unitDefaults.weight]),
            unit: unitDefaults.weight
          }
        }
      };
    }

    return line;
  });

  if (!existingWater && waterL > 1e-6) {
    next.push(
      sizedLine(deps, unitDefaults, {
        name: "Water",
        category: "water",
        brix: "0.00",
        secondary: false,
        volumeL: waterL,
        sg: 1
      })
    );
  }

  return edit(state, { ingredients: next });
}

/* --------------------------------- Saving -------------------------------- */

/**
 * The stored recipe (`dataV2`) for builder data, in the web's save shape:
 * every builder field, `version: 2`, and the flags. Pass `advanced` only when
 * the recipe has the flag; it is left out otherwise, as on the web.
 */
export function recipeDataForSave(
  data: RecipeBuilderData,
  flags: { private: boolean; advanced?: boolean }
): RecipeData {
  return {
    version: 2,
    unitDefaults: data.unitDefaults,
    ingredients: data.ingredients,
    fg: data.fg,
    additives: data.additives,
    stabilizers: data.stabilizers,
    notes: data.notes,
    nutrients: data.nutrients,
    lossAdjustment: data.lossAdjustment,
    flags: {
      private: flags.private,
      ...(flags.advanced === undefined ? {} : { advanced: flags.advanced })
    }
  };
}
