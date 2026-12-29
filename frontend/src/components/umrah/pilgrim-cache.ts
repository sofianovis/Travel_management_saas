import type { QueryClient } from "@tanstack/react-query";
import { umrahPackageKey } from "@/lib/api/queries";
import type { Pilgrim, UmrahPackageDetail } from "@/lib/api/types";

/** Puts pilgrims the API just returned back in their programme, without reading it all again. */
export function replacePilgrims(client: QueryClient, packageId: string, pilgrims: readonly Pilgrim[]) {
  const changed = new Map(pilgrims.map((p) => [p.id, p]));
  client.setQueryData<UmrahPackageDetail>(
    umrahPackageKey(packageId),
    (old) => old && { ...old, pilgrims: old.pilgrims.map((p) => changed.get(p.id) ?? p) },
  );
}
