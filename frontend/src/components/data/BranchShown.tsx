import { Store } from "lucide-react";
import { useTranslations } from "use-intl";
import { useShownBranch } from "@/components/shell/use-shown-branch";
import { isolated } from "@/lib/format";
import { cn } from "cn";

/**
 * Above numbers and lists that count one branch: says which. `shared` names
 * what the same page shows for the whole agency whatever the branch.
 */
export function BranchShown({ shared, className }: { shared?: "umrah" | "customers"; className?: string }) {
  const t = useTranslations("common.branchShown");
  const shown = useShownBranch();
  if (!shown) return null;
  return (
    <p className={cn("mt-1.5 flex items-start gap-1.5 text-xs text-gray-600", className)}>
      <Store aria-hidden className="mt-0.5 size-3.5 shrink-0 text-gray-500" />
      <span>
        {shown === "all" ? t("all") : <b className="font-bold text-gray-900">{t("one", { name: isolated(shown.name) })}</b>}
        {shown !== "all" && shared && ` · ${t(shared)}`}
      </span>
    </p>
  );
}
