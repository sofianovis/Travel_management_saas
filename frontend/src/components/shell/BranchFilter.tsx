"use client";

import { useSyncExternalStore } from "react";
import { useBranches } from "@/lib/api/queries";
import { SELECTED_BRANCH_KEY, subscribeSession, type SessionUser } from "@/lib/session";
import { cn } from "cn";

const getSelectedBranch = () => localStorage.getItem(SELECTED_BRANCH_KEY) ?? "";

/**
 * Agency admins can limit every page to one branch (apiFetch sends it as
 * ?branchId=). In the top bar on desktop, in the menu on phones.
 */
export function BranchFilter({ user, className }: { user: SessionUser; className?: string }) {
  const selected = useSyncExternalStore(subscribeSession, getSelectedBranch, () => "");
  const enabled = user.role === "admin";
  const { data: branches = [] } = useBranches(enabled);
  if (!enabled || branches.length === 0) return null;

  const change = (branchId: string) => {
    if (branchId) localStorage.setItem(SELECTED_BRANCH_KEY, branchId);
    else localStorage.removeItem(SELECTED_BRANCH_KEY);
    // A full reload, so every page and cached list starts over with the filter.
    window.location.reload();
  };

  return (
    <select
      value={selected}
      onChange={(e) => change(e.target.value)}
      aria-label="تصفية حسب الفرع"
      className={cn(
        "rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm font-bold text-gray-700 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        className,
      )}
    >
      <option value="">كافة الفروع</option>
      {branches.map((b) => (
        <option key={b.id} value={b.id}>
          {b.closedAt ? `${b.name} (مغلق)` : b.name}
        </option>
      ))}
    </select>
  );
}
