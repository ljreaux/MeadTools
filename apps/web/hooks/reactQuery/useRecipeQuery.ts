// hooks/useRecipeQuery.ts
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useFetchWithAuth } from "@/hooks/auth/useFetchWithAuth";
import type {
  CreateRecipeResponse,
  GetRecipeResponse,
  RateRecipeResponse,
  RecipeDetailResponse,
  UpdateRecipeResponse,
} from "@meadtools/api-contract/contracts";
import { qk } from "@/lib/db/queryKeys";
import { parseRecipeData } from "@/lib/utils/parseRecipeData";
import { useAuthToken } from "@/hooks/auth/useAuthToken";
import { RecipeData } from "@/types/recipeData";

// --- Raw API shape from /api/recipes/:id ---
export type RecipeApiResponse = RecipeDetailResponse;

// --- Shared payload shape for create/update ---
type BaseRecipePayload = {
  name: string;
  private: boolean;
  activityEmailsEnabled: boolean;

  // ✅ new (preferred going forward)
  dataV2?: RecipeData;

  // legacy (keep optional during migration)
  recipeData?: string;
  yanFromSource?: string | null;
  yanContribution?: string;
  nutrientData?: string;
  advanced?: boolean;
  nuteInfo?: string | null;
  primaryNotes?: string[];
  secondaryNotes?: string[];
};

export type UpdateRecipePayload = BaseRecipePayload;
export type CreateRecipePayload = BaseRecipePayload;

// --- Parsed shape returned by useRecipeQuery ---
export type RecipeWithParsedFields = RecipeApiResponse &
  ReturnType<typeof parseRecipeData>;

// Public endpoint (no auth header)
async function fetchPublicRecipe(id: string): Promise<RecipeApiResponse> {
  const res = await fetch(`/api/recipes/${id}`);

  if (!res.ok) {
    const err: any = new Error(`HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }

  const json = (await res.json()) as GetRecipeResponse;
  return json.recipe;
}

export function useRecipeQuery(
  id: string,
  isLoggedIn: boolean,
  authLoading = false,
) {
  const fetchWithAuth = useFetchWithAuth();
  const token = useAuthToken();

  // Logged-out: we don't care about token
  // Logged-in: don't run the query until we actually *have* a token
  const hasToken = !!token;
  const enabled = !authLoading && (!isLoggedIn || hasToken);

  return useQuery<RecipeWithParsedFields>({
    queryKey: qk.recipe(id),
    enabled, // ⬅️ this is the key part

    queryFn: async () => {
      let base: RecipeApiResponse;

      if (!isLoggedIn) {
        // Public user → public endpoint
        base = await fetchPublicRecipe(id);
      } else {
        // Logged-in user → authed endpoint with Authorization header
        const json = await fetchWithAuth<GetRecipeResponse>(`/api/recipes/${id}`);
        base = json.recipe;
      }

      if (base.dataV2)
        return {
          ...base,
          averageRating: base.averageRating ?? 0,
          numberOfRatings: base?.ratings?.length ?? 0,
          emailNotifications: base.activityEmailsEnabled,
        } as RecipeWithParsedFields;

      // Parse JSON blobs into shaped data
      const parsed = parseRecipeData(base);

      // Merge raw + parsed into a single object for the client
      return {
        ...base,
        ...parsed,
      };
    },

    retry: false,
  });
}

// PATCH /api/recipes/:id
export function useUpdateRecipeMutation() {
  const fetchWithAuth = useFetchWithAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      body,
    }: {
      id: string;
      body: UpdateRecipePayload;
    }) => {
      return await fetchWithAuth<UpdateRecipeResponse>(`/api/recipes/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
    },
    onSuccess: (_data, variables) => {
      // refresh this specific recipe
      queryClient.invalidateQueries({ queryKey: qk.recipe(variables.id) });
    },
  });
}

// POST /api/recipes
export function useCreateRecipeMutation() {
  const fetchWithAuth = useFetchWithAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: [...qk.recipesList, "create"],
    mutationFn: async (body: CreateRecipePayload) => {
      return await fetchWithAuth<CreateRecipeResponse>("/api/recipes", {
        method: "POST",
        body: JSON.stringify(body),
        headers: {
          "Content-Type": "application/json",
        },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.recipesList });
      queryClient.invalidateQueries({ queryKey: qk.accountInfo });
    },
  });
}

export function useRateRecipeMutation() {
  const fetchWithAuth = useFetchWithAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: [...qk.recipesList, "rate"],
    mutationFn: async ({
      recipeId,
      rating,
    }: {
      recipeId: number;
      rating: number;
    }) => {
      return await fetchWithAuth<RateRecipeResponse>(
        `/api/recipes/${recipeId}/ratings`,
        {
          method: "POST",
          body: JSON.stringify({ rating }),
          headers: {
            "Content-Type": "application/json",
          },
        },
      );
    },
    onSuccess: (_data, variables) => {
      // Make sure recipe details + lists stay fresh
      queryClient.invalidateQueries({
        queryKey: qk.recipe(String(variables.recipeId)),
      });
      queryClient.invalidateQueries({ queryKey: qk.recipesList });
    },
  });
}
