import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";

import { recipeDataForSave } from "@meadtools/recipe-builder";

import { isConnectionError } from "@/api/errors";
import { useApiClient, useSession } from "@/providers/app-providers";

import { useRecipeBuilder, type RecipeDetails } from "./recipe-builder-provider";
import { recipeSaveFailure, type RecipeSaveFailure } from "./recipe-save-failure";

export type RecipeSaveProblem = RecipeSaveFailure | "nameRequired";

/**
 * A save whose reply was lost may have reached the server. Kept outside the
 * hook, since the save sheet can be closed and opened again before the retry.
 */
let replyLost = false;

/**
 * Saves the builder's recipe like the web: a new recipe (or a copy of the one
 * being edited) with `saveNew`, changes to the one being edited with
 * `saveChanges`. A failed save leaves the builder and its draft as they were.
 */
export function useRecipeSave() {
  const apiClient = useApiClient();
  const { session } = useSession();
  const queryClient = useQueryClient();
  const { view, target, markSaved } = useRecipeBuilder();
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<RecipeSaveProblem | null>(null);
  const inFlight = useRef(false);

  /** Runs one save; the result is its value, or why it did not happen. */
  async function run<T>(
    details: RecipeDetails,
    save: (name: string) => Promise<T>
  ): Promise<{ value: T } | { problem: RecipeSaveProblem | null }> {
    // A save already on its way: nothing to report.
    if (inFlight.current) return { problem: null };
    const name = details.name.trim();
    if (!name) {
      setProblem("nameRequired");
      return { problem: "nameRequired" };
    }
    inFlight.current = true;
    setSaving(true);
    setProblem(null);
    try {
      return { value: await save(name) };
    } catch (error) {
      const failure = recipeSaveFailure(error);
      setProblem(failure);
      return { problem: failure };
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  /**
   * Saves a new recipe and returns its id, or null when it was not saved.
   * `advanced` keeps an opened draft's flag, as the web does.
   */
  const saveNew = async (details: RecipeDetails, options?: { advanced?: boolean }) => {
    const result = await run(details, async (name) => {
      const created = await apiClient
        .createRecipe({
          name,
          dataV2: recipeDataForSave(view.data, { private: details.private, advanced: options?.advanced }),
          private: details.private,
          activityEmailsEnabled: details.notify,
          ...(replyLost ? { retry: true } : {})
        })
        .catch((error: unknown) => {
          if (isConnectionError(error)) replyLost = true;
          throw error;
        });
      replyLost = false;
      void queryClient.invalidateQueries({ queryKey: ["recipes", session?.id] });
      return created.id;
    });
    return "value" in result ? result.value : null;
  };

  /**
   * Saves changes to the recipe being edited. The result is null once they
   * are saved, or why they were not.
   */
  const saveChanges = async (): Promise<RecipeSaveProblem | null> => {
    if (target.kind !== "edit") return null;
    const { recipeId, details } = target;
    const data = view.data;
    const result = await run(details, async (name) => {
      await apiClient.updateRecipe(recipeId, {
        name,
        private: details.private,
        activityEmailsEnabled: details.notify,
        dataV2: recipeDataForSave(data, { private: details.private })
      });
      markSaved({ data, name, private: details.private, notify: details.notify });
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ["recipes", session?.id] }),
        queryClient.invalidateQueries({ queryKey: ["recipe", session?.id, recipeId] }),
        queryClient.invalidateQueries({ queryKey: ["recipe-costs", session?.id, recipeId] })
      ]);
    });
    return "value" in result ? null : (result.problem ?? "failed");
  };

  return { saveNew, saveChanges, saving, problem, clearProblem: () => setProblem(null) };
}
