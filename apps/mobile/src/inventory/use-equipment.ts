import { useQuery } from "@tanstack/react-query";

import { useApiClient, useSession } from "@/providers/app-providers";

export function useEquipment() {
  const api = useApiClient();
  const { session } = useSession();
  return useQuery({
    queryKey: ["equipment", session?.id],
    queryFn: () => api.getEquipment(),
    enabled: Boolean(session)
  });
}
