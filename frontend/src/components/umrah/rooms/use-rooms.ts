import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { queryKeys, umrahPackageKey, useApiAction } from "@/lib/api/queries";
import type { Gender, RoomType, UmrahPackageDetail, UmrahRoom } from "@/lib/api/types";

/** The changes staff make to the rooms of one hotel. */
export function useRooms(packageId: string, stayId: string) {
  const client = useQueryClient();
  const run = useApiAction();
  const path = `/umrah/stays/${stayId}`;
  const key = umrahPackageKey(packageId);

  /** The API answers with all the rooms of the hotel, a colleague's changes included. */
  const send = async (
    request: () => Promise<UmrahRoom[]>,
    { onDone, ...options }: { success?: string; invalidate?: (readonly string[])[]; onDone?: (rooms: UmrahRoom[]) => void } = {},
  ) => {
    const result = await run(request, options);
    if (result.ok) {
      client.setQueryData<UmrahPackageDetail>(
        key,
        (old) =>
          old && { ...old, rooms: old.stays.flatMap(({ id }) => (id === stayId ? result.data : old.rooms.filter((room) => room.stayId === id))) },
      );
      onDone?.(result.data);
    }
    // Refused: often because the rooms are not those on screen any more.
    else void client.invalidateQueries({ queryKey: key });
    return result;
  };
  /** The same, for a button: resolves to false when refused. */
  const ask = async (...args: Parameters<typeof send>) => (await send(...args)).ok;

  return {
    add: (roomType: RoomType, pilgrimIds?: readonly string[], success?: string) =>
      ask(() => api.post(`${path}/rooms`, { roomType, pilgrimIds }), { success }),
    /** Null: out of their room. */
    move: (pilgrimIds: readonly string[], roomId: string | null, success?: string) =>
      ask(() => api.patch(`${path}/places`, { pilgrimIds, roomId }), { success }),
    change: (roomId: string, change: { roomType?: RoomType; number?: string }) => send(() => api.patch(`${path}/rooms/${roomId}`, change)),
    remove: (roomId: string) => ask(() => api.del(`${path}/rooms/${roomId}`)),
    clear: () => ask(() => api.del(`${path}/rooms`), { invalidate: [queryKeys.activity] }),
    /** Finds a room for those who have none; `again` removes the rooms first and places everyone anew. */
    propose: (again: boolean, onDone: (rooms: UmrahRoom[]) => void) =>
      ask(() => api.post(`${path}/proposal`, { again }), { onDone, invalidate: again ? [queryKeys.activity] : [] }),
    copyFrom: (fromStayId: string, success: string) =>
      ask(() => api.post(`${path}/copy`, { fromStayId }), { success, invalidate: [queryKeys.activity] }),
    /** Written on the customer's file: without it nobody can say where they sleep. */
    setSex: async (customerId: string, gender: Gender) =>
      (await run(() => api.patch(`/customers/${customerId}`, { gender, base: { gender: null } }), { invalidate: [queryKeys.customers, key] })).ok,
  };
}

export type RoomActions = ReturnType<typeof useRooms>;
