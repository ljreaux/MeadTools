import { useQuery } from "@tanstack/react-query";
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
      return res.json();
    },
  });
};
