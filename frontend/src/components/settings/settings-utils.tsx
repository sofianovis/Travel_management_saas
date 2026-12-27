import type { QueryKey } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { queryKeys } from "@/lib/api/queries";

/** A branch or staff change shows in both lists and in the log. */
export const TEAM_KEYS: QueryKey[] = [queryKeys.branches, queryKeys.staff, queryKeys.activity];

/** The branch or account as it is now: they are only served as whole lists. Gone from the list, the API will say so on save. */
export const latestOf = async <T extends { id: string }>(path: string, known: T): Promise<T> =>
  (await api.get<T[]>(path)).find(({ id }) => id === known.id) ?? known;
