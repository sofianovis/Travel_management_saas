import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { umrahPackageKey, useApiAction } from "@/lib/api/queries";
import type { Pilgrim, UmrahPackageDetail } from "@/lib/api/types";

/** Ticks the contract of a whole booking as signed, or not any more. Resolves to false when refused. */
export function useSignContract(packageId: string) {
  const client = useQueryClient();
  const run = useApiAction();
  return async (bookingId: string, signed: boolean): Promise<boolean> => {
    const result = await run(() => api.patch<Pilgrim[]>(`/umrah/bookings/${bookingId}/contract`, { signed }));
    if (result.ok) {
      const changed = new Map(result.data.map((p) => [p.id, p]));
      client.setQueryData<UmrahPackageDetail>(
        umrahPackageKey(packageId),
        (old) => old && { ...old, pilgrims: old.pilgrims.map((p) => changed.get(p.id) ?? p) },
      );
    }
    return result.ok;
  };
}
