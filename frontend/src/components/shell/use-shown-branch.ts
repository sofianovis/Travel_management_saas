"use client";

import { useSyncExternalStore } from "react";
import { isAgencyAdmin, useBranches, useOwnBranch } from "@/lib/api/queries";
import { getSelectedBranch, subscribeSession } from "@/lib/session";
import { useSessionUser } from "./SessionContext";

/** The id of the branch an admin limited every page to; "" for all of them. */
export const useSelectedBranch = () => useSyncExternalStore(subscribeSession, getSelectedBranch, () => "");

/** One branch, or every branch of an agency that has several. */
export type ShownBranch = { name: string } | "all";

/**
 * Whose numbers a page or a printed report shows: the branch of the staff
 * member, or the one the admin chose. Null when there is nothing to tell
 * apart (an agency with one branch); undefined while it is being read.
 */
export function useShownBranch(): ShownBranch | null | undefined {
  const user = useSessionUser();
  const admin = isAgencyAdmin(user);
  const selected = useSelectedBranch();
  const { data: branches } = useBranches(admin);
  const { data: own } = useOwnBranch(user.branchId, !admin);
  if (!admin) return own && (own.branchName === null ? null : { name: own.branchName });
  if (!branches) return undefined;
  if (branches.length <= 1) return null;
  return selected ? branches.find(({ id }) => id === selected) : "all";
}
