import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { queryKeys, useApiAction } from "@/lib/api/queries";
import type { FollowUpStep, Pilgrim, PilgrimStep } from "@/lib/api/types";
import { replacePilgrims } from "../pilgrim-cache";

/** What is left out stays as it is; a new state without a day is dated today. */
export type StepChange = Partial<Pick<PilgrimStep, "state" | "number" | "date">>;

/** Changes one step of one or many pilgrims of a programme. Resolves to false when refused. */
export function useChangeStep(packageId: string) {
  const client = useQueryClient();
  const run = useApiAction();
  return async (step: FollowUpStep, pilgrimIds: readonly string[], change: StepChange): Promise<boolean> => {
    // The visa also shows on the customers' own trips.
    const invalidate = step === "visa" ? [[...queryKeys.customers, "detail"], queryKeys.activity] : [queryKeys.activity];
    const result = await run(() => api.patch<Pilgrim[]>(`/umrah/${packageId}/steps`, { step, pilgrimIds, ...change }), { invalidate });
    if (result.ok) replacePilgrims(client, packageId, result.data);
    return result.ok;
  };
}
