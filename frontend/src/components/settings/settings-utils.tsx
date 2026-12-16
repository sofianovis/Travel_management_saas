import type { QueryKey } from "@tanstack/react-query";
import { queryKeys } from "@/lib/api/queries";

/** A branch or staff change shows in both lists and in the log. */
export const TEAM_KEYS: QueryKey[] = [queryKeys.branches, queryKeys.staff, queryKeys.activity];
