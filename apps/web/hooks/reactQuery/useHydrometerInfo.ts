"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { qk } from "@/lib/db/queryKeys";
import { useFetchWithAuth } from "@/hooks/auth/useFetchWithAuth";
import type {
  HydrometerAccountResponse,
  HydrometerDeviceResponse,
  HydrometerTokenResponse,
} from "@meadtools/api-contract/contracts";

export type Device = HydrometerDeviceResponse;

// Partial: generating a token can create this cache entry before it loads.
export type HydrometerInfo = Partial<HydrometerAccountResponse>;

export function useHydrometerInfo() {
  const fetchWithAuth = useFetchWithAuth();

  return useQuery<HydrometerInfo>({
    queryKey: qk.hydrometerInfo,
    queryFn: async () => {
      return await fetchWithAuth<HydrometerAccountResponse>("/api/hydrometer");
    },

    staleTime: 5 * 60 * 1000
  });
}

export function useGenerateHydrometerToken() {
  const fetchWithAuth = useFetchWithAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const res = await fetchWithAuth<HydrometerTokenResponse>(
        "/api/hydrometer/token",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({})
        }
      );

      return res.token;
    },
    onSuccess: (token) => {
      queryClient.setQueryData<HydrometerInfo | undefined>(
        qk.hydrometerInfo,
        (old) => ({
          ...(old || {}),
          hydro_token: token
        })
      );
    }
  });
}
