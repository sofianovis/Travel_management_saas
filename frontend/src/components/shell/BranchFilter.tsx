"use client";

import { useEffect } from "react";
import { useTranslations } from "use-intl";
import { useBranches } from "@/lib/api/queries";
import { forgetDeletedBranch, selectBranch, type SessionUser } from "@/lib/session";
import { cn } from "cn";
import { useSelectedBranch } from "./use-shown-branch";

/**
 * Agency admins can limit every page to one branch (apiFetch sends it as
 * ?branchId=). In the top bar on desktop, in the menu on phones.
 */
export function BranchFilter({ user, className }: { user: SessionUser; className?: string }) {
  const t = useTranslations("shell.branches");
  const selected = useSelectedBranch();
  const enabled = user.role === "admin";
  const { data: branches = [] } = useBranches(enabled);
  // Deleted since it was chosen: every list would be empty while the box says "all".
  const gone = selected !== "" && branches.length > 0 && !branches.some(({ id }) => id === selected);
  useEffect(() => {
    if (gone) forgetDeletedBranch();
  }, [gone]);
  // One branch is the whole agency: nothing to choose, except to undo an older choice.
  if (!enabled || (branches.length <= 1 && !selected)) return null;

  return (
    <select
      value={selected}
      onChange={(e) => selectBranch(e.target.value)}
      aria-label={t("label")}
      className={cn(
        "rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm font-bold text-gray-700 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        className,
      )}
    >
      <option value="">{t("all")}</option>
      {branches.map((b) => (
        <option key={b.id} value={b.id}>
          {b.closedAt ? t("closed", { name: b.name }) : b.name}
        </option>
      ))}
    </select>
  );
}
