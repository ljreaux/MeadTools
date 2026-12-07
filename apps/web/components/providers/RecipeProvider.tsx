"use client";

import {
  IngredientCatalogItem,
  IngredientLine,
  RecipeData,
  RecipeUnitDefaults,
  WeightUnit,
  VolumeUnit,
  AdditiveLine,
  AdditiveCatalogItem,
  NoteLine,
  genLineId
} from "@/types/recipeData";
import {
  applyRecipeBuilderAction,
  createRecipeBuilderState,
  selectRecipeBuilderView,
  type RecipeBuilderAction,
  type RecipeBuilderData,
  type RecipeBuilderDeps,
  type RecipeBuilderState
} from "@meadtools/recipe-builder";
import type { RecipeDerivedState } from "@meadtools/core/derived";
import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useState
} from "react";
import { useIngredientsQuery } from "@/hooks/reactQuery/useIngredientsQuery";
import { useAdditivesQuery } from "@/hooks/reactQuery/useAdditivesQuery";
import { NutrientData } from "@/types/nutrientData";

type HydratePayload = RecipeBuilderData;

type RecipeContextValue = {
  data: Pick<
    RecipeData,
    | "unitDefaults"
    | "ingredients"
    | "fg"
    | "stabilizers"
    | "additives"
    | "notes"
    | "nutrients"
    | "lossAdjustment"
  >;

  derived: RecipeDerivedState;

  loss: {
    estimatedPercentage: number | null;
    secondaryEstimatedPercentage: number | null;
    setEnabled: (enabled: boolean) => void;
    setMode: (mode: "estimated" | "manual") => void;
    setManualPercentage: (percentage: number) => void;
    setSecondaryEnabled: (enabled: boolean) => void;
    setSecondaryPercentage: (percentage: number) => void;
  };

  ingredient: {
    add: () => void;
    remove: (lineId: string) => void;
    reorder: (next: IngredientLine[]) => void;

    setName: (lineId: string, name: string) => void;
    selectCatalog: (lineId: string, item: IngredientCatalogItem) => void;

    setBrix: (lineId: string, brix: string) => void;

    setWeightValue: (lineId: string, value: string) => void;
    setWeightUnit: (lineId: string, unit: WeightUnit) => void;

    setVolumeValue: (lineId: string, value: string) => void;
    setVolumeUnit: (lineId: string, unit: VolumeUnit) => void;

    setSecondary: (lineId: string, secondary: boolean) => void;
    fillToNext: (lineId: string) => void;
  };
  stabilizers: {
    addingStabilizers: boolean;
    toggleStabilizers: (val: boolean) => void;

    takingPh: boolean;
    toggleTakingPh: (val: boolean) => void;

    phReading: string;
    updatePhReading: (val: string) => void;

    stabilizerType: "kmeta" | "nameta";
    setStabilizerType: (val: "kmeta" | "nameta") => void;

    sorbate: number;
    sulfite: number;
    campden: number;
  };
  additives: {
    add: () => void;
    remove: (lineId: string) => void;
    reorder: (next: AdditiveLine[]) => void;

    setName: (lineId: string, name: string) => void;
    setAmount: (lineId: string, amount: string) => void;
    setUnit: (lineId: string, unit: string) => void;
  };

  notes: {
    primary: NoteGroupApi;
    secondary: NoteGroupApi;
  };
  setFg: (fg: string) => void;
  setUnitDefaults: (next: RecipeUnitDefaults) => void;
  setIngredientsToTarget: (og: number, volume: number) => void;
  adjustSecondaryToTargetBacksweetenedFg: (sg: number) => void;
  setPrimaryTargetsWithRatios: (props: {
    targetOg: number;
    targetVolume: number;
    ratios: { lineId: string; pct: number }[];
  }) => void;
  scaleRecipe: (
    targetVolume: number,
    opts?: { mode?: "total" | "primary" }
  ) => void;

  catalog: {
    ingredientList: IngredientCatalogItem[];
    loadingIngredients: boolean;
    additiveList: AdditiveCatalogItem[];
    loadingAdditives: boolean;
  };

  meta: {
    isDirty: boolean;
    hydratedRecipeData: HydratePayload | null;
    markSaved: () => void;
    markDirty: () => void;
    hydrate: (next: HydratePayload) => void;
    reset: () => void;

    setNutrients: (next: NutrientData, opts?: { silent?: boolean }) => void;
    /** Edits the nutrients from the latest state (`derived.nutrientValueForRecipe`). */
    updateNutrients: (
      update: (current: NutrientData) => NutrientData,
      opts?: { silent?: boolean }
    ) => void;
  };
};

type NoteGroupApi = {
  add: () => void;
  remove: (lineId: string) => void;
  setText: (lineId: string, text: string) => void;
  setDetails: (lineId: string, details: string) => void;
  reorder: (next: NoteLine[]) => void;
};

type PreferredUnits = "US" | "METRIC";

function preferredToUnitDefaults(
  preferred: PreferredUnits | null
): RecipeUnitDefaults {
  return preferred === "METRIC"
    ? { weight: "kg", volume: "L" }
    : { weight: "lb", volume: "gal" };
}

const builderDeps: RecipeBuilderDeps = { createLineId: genLineId };

function recipeReducer(state: RecipeBuilderState, action: RecipeBuilderAction) {
  return applyRecipeBuilderAction(state, action, builderDeps);
}

const RecipeContext = createContext<RecipeContextValue | null>(null);

/**
 * Web adapter for the shared recipe builder state in
 * `@meadtools/recipe-builder`: it adds the catalogs, preferred units and
 * React context; every edit is a shared builder action.
 */
export function RecipeProvider({ children }: { children: ReactNode }) {
  const { data: ingredientList = [], isLoading: loadingIngredients } =
    useIngredientsQuery();
  const { data: additiveList = [], isLoading: loadingAdditives } =
    useAdditivesQuery();
  // fallback for SSR + first paint
  const [preferredDefaults, setPreferredDefaults] =
    useState<RecipeUnitDefaults>({
      weight: "lb",
      volume: "gal"
    });

  useEffect(() => {
    try {
      const preferred = localStorage.getItem("units") as PreferredUnits | null;
      setPreferredDefaults(preferredToUnitDefaults(preferred));
    } catch {
      // ignore
    }
  }, []);

  const [state, dispatch] = useReducer(recipeReducer, undefined, () =>
    createRecipeBuilderState(builderDeps)
  );

  // The view depends only on the recipe inputs, not on dirty tracking.
  const view = useMemo(
    () => selectRecipeBuilderView(state),
    [
      state.unitDefaults,
      state.ingredients,
      state.fg,
      state.additives,
      state.notes,
      state.stabilizers,
      state.nutrients,
      state.lossInput,
      state.savedEstimate
    ]
  );

  const actions = useMemo(
    () => ({
      loss: {
        setEnabled: (enabled: boolean) =>
          dispatch({ type: "loss/setEnabled", enabled }),
        setMode: (mode: "estimated" | "manual") =>
          dispatch({ type: "loss/setMode", mode }),
        setManualPercentage: (percentage: number) =>
          dispatch({ type: "loss/setManualPercentage", percentage }),
        setSecondaryEnabled: (enabled: boolean) =>
          dispatch({ type: "loss/setSecondaryEnabled", enabled }),
        setSecondaryPercentage: (percentage: number) =>
          dispatch({ type: "loss/setSecondaryPercentage", percentage })
      },
      ingredient: {
        add: () => dispatch({ type: "ingredient/add" }),
        remove: (lineId) => dispatch({ type: "ingredient/remove", lineId }),
        reorder: (ingredients) =>
          dispatch({ type: "ingredient/reorder", ingredients }),
        setName: (lineId, name) =>
          dispatch({ type: "ingredient/setName", lineId, name }),
        selectCatalog: (lineId, item) =>
          dispatch({ type: "ingredient/selectCatalog", lineId, item }),
        setBrix: (lineId, brix) =>
          dispatch({ type: "ingredient/setBrix", lineId, brix }),
        setWeightValue: (lineId, value) =>
          dispatch({ type: "ingredient/setWeightValue", lineId, value }),
        setWeightUnit: (lineId, unit) =>
          dispatch({ type: "ingredient/setWeightUnit", lineId, unit }),
        setVolumeValue: (lineId, value) =>
          dispatch({ type: "ingredient/setVolumeValue", lineId, value }),
        setVolumeUnit: (lineId, unit) =>
          dispatch({ type: "ingredient/setVolumeUnit", lineId, unit }),
        setSecondary: (lineId, secondary) =>
          dispatch({ type: "ingredient/setSecondary", lineId, secondary }),
        fillToNext: (lineId) =>
          dispatch({ type: "ingredient/fillToNext", lineId })
      } satisfies RecipeContextValue["ingredient"],
      stabilizers: {
        toggleStabilizers: (adding: boolean) =>
          dispatch({ type: "stabilizers/setAdding", adding }),
        toggleTakingPh: (takingPh: boolean) =>
          dispatch({ type: "stabilizers/setTakingPh", takingPh }),
        updatePhReading: (phReading: string) =>
          dispatch({ type: "stabilizers/setPhReading", phReading }),
        setStabilizerType: (stabilizerType: "kmeta" | "nameta") =>
          dispatch({ type: "stabilizers/setType", stabilizerType })
      },
      notes: {
        primary: noteGroupApi(dispatch, "primary"),
        secondary: noteGroupApi(dispatch, "secondary")
      },
      setFg: (fg: string) => dispatch({ type: "setFg", fg }),
      setUnitDefaults: (unitDefaults: RecipeUnitDefaults) =>
        dispatch({ type: "setUnitDefaults", unitDefaults }),
      setIngredientsToTarget: (og: number, volume: number) =>
        dispatch({ type: "setIngredientsToTarget", og, volume }),
      adjustSecondaryToTargetBacksweetenedFg: (targetSg: number) =>
        dispatch({ type: "adjustSecondaryToTargetBacksweetenedFg", targetSg }),
      setPrimaryTargetsWithRatios: (props: {
        targetOg: number;
        targetVolume: number;
        ratios: { lineId: string; pct: number }[];
      }) => dispatch({ type: "setPrimaryTargetsWithRatios", ...props }),
      scaleRecipe: (
        targetVolume: number,
        opts?: { mode?: "total" | "primary" }
      ) => dispatch({ type: "scaleRecipe", targetVolume, mode: opts?.mode }),
      meta: {
        markSaved: () => dispatch({ type: "markSaved" }),
        markDirty: () => dispatch({ type: "markDirty" }),
        hydrate: (data: HydratePayload) => dispatch({ type: "hydrate", data }),
        setNutrients: (nutrients: NutrientData, opts?: { silent?: boolean }) =>
          dispatch({ type: "setNutrients", nutrients, silent: opts?.silent }),
        updateNutrients: (
          update: (current: NutrientData) => NutrientData,
          opts?: { silent?: boolean }
        ) => dispatch({ type: "updateNutrients", update, silent: opts?.silent })
      }
    }),
    []
  );

  const reset = useMemo(
    () => () => dispatch({ type: "reset", unitDefaults: preferredDefaults }),
    [preferredDefaults]
  );

  const additivesApi = useMemo<RecipeContextValue["additives"]>(
    () => ({
      add: () => dispatch({ type: "additive/add" }),
      remove: (lineId) => dispatch({ type: "additive/remove", lineId }),
      reorder: (additives) => dispatch({ type: "additive/reorder", additives }),
      setName: (lineId, name) =>
        dispatch({
          type: "additive/setName",
          lineId,
          name,
          catalogItem: additiveList.find((a) => a.name === name)
        }),
      setAmount: (lineId, amount) =>
        dispatch({ type: "additive/setAmount", lineId, amount }),
      setUnit: (lineId, unit) =>
        dispatch({ type: "additive/setUnit", lineId, unit })
    }),
    [additiveList]
  );

  const value: RecipeContextValue = useMemo(() => {
    const { data, stabilizerResults, estimatedLossPercentage } = view;
    return {
      data,
      derived: view.derived,
      loss: {
        ...actions.loss,
        estimatedPercentage:
          estimatedLossPercentage == null
            ? null
            : data.lossAdjustment.mode === "estimated"
              ? data.lossAdjustment.percentage
              : estimatedLossPercentage,
        secondaryEstimatedPercentage: view.secondaryEstimatedPercentage
      },
      ingredient: actions.ingredient,
      stabilizers: {
        ...actions.stabilizers,
        addingStabilizers: data.stabilizers.adding,
        takingPh: data.stabilizers.takingPh,
        phReading: data.stabilizers.phReading,
        stabilizerType: data.stabilizers.type,
        sorbate: stabilizerResults.sorbate,
        sulfite: stabilizerResults.sulfite,
        campden: stabilizerResults.campden
      },
      additives: additivesApi,
      notes: actions.notes,
      setFg: actions.setFg,
      setUnitDefaults: actions.setUnitDefaults,
      setIngredientsToTarget: actions.setIngredientsToTarget,
      adjustSecondaryToTargetBacksweetenedFg:
        actions.adjustSecondaryToTargetBacksweetenedFg,
      setPrimaryTargetsWithRatios: actions.setPrimaryTargetsWithRatios,
      scaleRecipe: actions.scaleRecipe,
      catalog: {
        ingredientList,
        loadingIngredients,
        additiveList,
        loadingAdditives
      },
      meta: {
        ...actions.meta,
        isDirty: state.isDirty,
        hydratedRecipeData: state.hydratedRecipeData,
        reset
      }
    };
  }, [
    view,
    actions,
    additivesApi,
    reset,
    ingredientList,
    loadingIngredients,
    additiveList,
    loadingAdditives,
    state.isDirty,
    state.hydratedRecipeData
  ]);

  return (
    <RecipeContext.Provider value={value}>{children}</RecipeContext.Provider>
  );
}

function noteGroupApi(
  dispatch: (action: RecipeBuilderAction) => void,
  group: "primary" | "secondary"
): NoteGroupApi {
  return {
    add: () => dispatch({ type: "note/add", group }),
    remove: (lineId) => dispatch({ type: "note/remove", group, lineId }),
    reorder: (notes) => dispatch({ type: "note/reorder", group, notes }),
    setText: (lineId, text) =>
      dispatch({ type: "note/setText", group, lineId, text }),
    setDetails: (lineId, details) =>
      dispatch({ type: "note/setDetails", group, lineId, details })
  };
}

export function useRecipe() {
  const ctx = useContext(RecipeContext);
  if (!ctx) throw new Error("useRecipe must be used within a RecipeProvider");
  return ctx;
}
