import { useQuery } from "@tanstack/react-query";
import type { BjcpIngredientsResponse } from "@meadtools/api-contract/contracts";
import type { Ingredient } from "./useMeadStyle";
import { apiBaseUrl } from "@/lib/api";

export const useIngredients = () => {
  return useQuery<Ingredient[]>({
    queryKey: ["ingredients", "2015", apiBaseUrl],
    queryFn: async () => {
      const res = await fetch(`${apiBaseUrl}/api/bjcp-ingredients`);
      if (!res.ok) {
        throw new Error("Failed to fetch ingredient data");
      }
      const catalog = (await res.json()) as BjcpIngredientsResponse;
      return catalog.filter(
        (row): row is typeof row & Ingredient =>
          !!row.label && !!row.value && !!row.category
      );
    },
  });
};
