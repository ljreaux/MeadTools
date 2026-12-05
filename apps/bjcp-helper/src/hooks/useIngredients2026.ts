import { useQuery } from "@tanstack/react-query";
import { fetchSharedIngredients } from "@/lib/mead2026/ingredients";
import { apiBaseUrl } from "@/lib/api";

export function useIngredients2026() {
  return useQuery({
    queryKey: ["ingredients", "2026", apiBaseUrl],
    queryFn: ({ signal }) => fetchSharedIngredients(apiBaseUrl, signal),
    staleTime: 15 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: false
  });
}
