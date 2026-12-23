import { useQuery } from "@tanstack/react-query";
import { useWorkspace } from "@/components/shared";
import { api } from "./apiClient";
import type { DriverOption } from "./domain";

export async function fetchEligibleDrivers(
  warehouseId: string,
  signal?: AbortSignal,
): Promise<DriverOption[]> {
  const drivers: DriverOption[] = [];
  let page = 1;
  while (true) {
    const result = await api<DriverOption[]>("/users/drivers", {
      params: { warehouseId, page, limit: 100 },
      signal,
    });
    drivers.push(...result.data);
    if (!result.meta || page >= result.meta.totalPages || !result.data.length)
      break;
    page++;
  }
  return drivers;
}

export function useEligibleDrivers(warehouseId: string, enabled = true) {
  const { user } = useWorkspace();
  return useQuery({
    queryKey: ["data", user.id, user.role, "/users/drivers", { warehouseId }],
    enabled: !!warehouseId && enabled,
    queryFn: ({ signal }) => fetchEligibleDrivers(warehouseId, signal),
  });
}
