import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useApiClient } from "@/providers/app-providers";

/**
 * Whether the server accepts chat photos right now. The Chat tab stays open in
 * the background, so this asks again each time the screen comes into view. A
 * failed check keeps the last answer: it must not close a chat being typed in.
 */
export function usePhotosEnabled(userId: number) {
  const api = useApiClient();
  const client = useQueryClient();
  const access = useQuery({
    queryKey: ["chat-access", userId],
    queryFn: () => api.getChatAccess(),
    staleTime: 5_000,
    retry: false
  });
  useFocusEffect(
    useCallback(() => {
      let current = true;
      api.getChatAccess().then(
        (status) => {
          if (current) client.setQueryData(["chat-access", userId], status);
        },
        () => {}
      );
      return () => {
        current = false;
      };
    }, [api, client, userId])
  );
  return access.data?.photosEnabled ?? false;
}
