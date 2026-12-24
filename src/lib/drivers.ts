import { useQuery } from "@tanstack/react-query";
import { useWorkspace } from "@/components/shared";
import { ApiError, api, type Params } from "./apiClient";
import { admin, type DriverOption, type Role } from "./domain";

async function collect(path: string, params: Params, signal?: AbortSignal) {
  const drivers: DriverOption[] = [];
  for (let page = 1; ; page++) {
    const result = await api<DriverOption[]>(path, {
      params: { ...params, page, limit: 100 },
      signal,
    });
    drivers.push(...result.data);
    if (!result.meta || page >= result.meta.totalPages || !result.data.length)
      return drivers;
  }
}
/**
 * API versions without the driver directory treat "drivers" as a user ID and
 * answer 400, 403 or 404. Admins can read the same people from the user list.
 */
export async function fetchEligibleDrivers(
  warehouseId: string,
  role: Role,
  signal?: AbortSignal,
): Promise<DriverOption[]> {
  try {
    return await collect("/users/drivers", { warehouseId }, signal);
  } catch (e) {
    if (
      role === admin &&
      e instanceof ApiError &&
      [400, 403, 404].includes(e.status)
    )
      return collect(
        "/users",
        { role: "DRIVER", status: "ACTIVE", warehouseId },
        signal,
      );
    throw e;
  }
}

export function useEligibleDrivers(warehouseId: string, enabled = true) {
  const { user } = useWorkspace();
  return useQuery({
    queryKey: ["data", user.id, user.role, "/users/drivers", { warehouseId }],
    enabled: !!warehouseId && enabled,
    queryFn: ({ signal }) =>
      fetchEligibleDrivers(warehouseId, user.role, signal),
  });
}
