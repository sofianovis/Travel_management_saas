import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { useApiAction } from "@/lib/api/queries";
import type { Pilgrim } from "@/lib/api/types";
import { replacePilgrims } from "./pilgrim-cache";

/** Ticks the contract of a whole booking as signed, or not any more. Resolves to false when refused. */
export function useSignContract(packageId: string) {
  const client = useQueryClient();
  const run = useApiAction();
  return async (bookingId: string, signed: boolean): Promise<boolean> => {
    const result = await run(() => api.patch<Pilgrim[]>(`/umrah/bookings/${bookingId}/contract`, { signed }));
    if (result.ok) replacePilgrims(client, packageId, result.data);
    return result.ok;
  };
}
