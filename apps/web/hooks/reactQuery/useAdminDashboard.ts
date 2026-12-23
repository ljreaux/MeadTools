"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { useFetchWithAuth } from "@/hooks/auth/useFetchWithAuth";
import type {
  AdminBrewDetailResponse,
  AdminBrewsPageResponse,
  AdminChatUsageReportResponse,
  AdminSummaryResponse,
} from "@meadtools/api-contract/contracts";
import { qk } from "@/lib/db/queryKeys";

export function useAdminSummary() {
  const fetchWithAuth = useFetchWithAuth();

  return useQuery<AdminSummaryResponse>({
    queryKey: qk.adminSummary,
    queryFn: () => fetchWithAuth<AdminSummaryResponse>("/api/admin/summary"),
    staleTime: 60 * 1000,
  });
}

export function useAdminChatUsage(filters: {
  from: string;
  to: string;
  environment?: string;
  model?: string;
  status?: string;
  query?: string;
  page?: number;
  limit?: number;
}) {
  const fetchWithAuth = useFetchWithAuth();
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== "")
      searchParams.set(key, String(value));
  }

  return useQuery<AdminChatUsageReportResponse>({
    queryKey: qk.adminChatUsage(filters),
    queryFn: () =>
      fetchWithAuth<AdminChatUsageReportResponse>(
        `/api/admin/chat/usage?${searchParams.toString()}`,
      ),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}

export function useAdminBrews({
  page,
  limit,
  query,
  stage,
  status,
}: {
  page: number;
  limit: number;
  query?: string;
  stage?: string;
  status?: string;
}) {
  const fetchWithAuth = useFetchWithAuth();
  const searchParams = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });

  if (query) searchParams.set("query", query);
  if (stage) searchParams.set("stage", stage);
  if (status) searchParams.set("status", status);

  return useQuery<AdminBrewsPageResponse>({
    queryKey: qk.adminBrews.list(
      page,
      limit,
      query ?? "",
      stage ?? "",
      status ?? "",
    ),
    queryFn: () =>
      fetchWithAuth<AdminBrewsPageResponse>(
        `/api/admin/brews?${searchParams.toString()}`,
      ),
    placeholderData: keepPreviousData,
    staleTime: 60 * 1000,
  });
}

export function useAdminBrew(brewId?: string) {
  const fetchWithAuth = useFetchWithAuth();

  return useQuery<AdminBrewDetailResponse>({
    queryKey: qk.adminBrews.detail(brewId ?? ""),
    enabled: Boolean(brewId),
    queryFn: () => fetchWithAuth<AdminBrewDetailResponse>(`/api/admin/brews/${brewId}`),
    staleTime: 60 * 1000,
  });
}
