import type { ReactNode } from "react";
import { useTranslations } from "use-intl";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "cn";

/** One number on top of a page: icon, label and value (a placeholder while it loads). */
export function StatCard({
  icon,
  label,
  value,
  tone,
  warn = false,
  failed = false,
}: {
  icon: ReactNode;
  label: string;
  value?: number | string;
  /** Icon colours, e.g. "bg-blue-50 text-blue-600". */
  tone: string;
  warn?: boolean;
  /** The number could not be read: says so instead of waiting for ever. */
  failed?: boolean;
}) {
  const t = useTranslations("common.reading");
  return (
    <div className={cn("flex items-center gap-4 rounded-2xl border bg-card p-4 shadow-sm md:p-6", warn ? "border-red-100" : "border-gray-100")}>
      <div className={cn("rounded-xl p-3 md:p-4 [&_svg]:size-6", tone)}>{icon}</div>
      <div>
        <p className={cn("mb-1 text-sm", warn ? "font-medium text-red-600" : "text-muted-foreground")}>{label}</p>
        {value === undefined && failed ? (
          <p className="text-sm text-muted-foreground">{t("noNumber")}</p>
        ) : value === undefined ? (
          <Skeleton className="h-8 w-12" />
        ) : (
          <p className={cn("text-2xl font-bold", warn ? "text-red-700" : "text-gray-900")}>{value}</p>
        )}
      </div>
    </div>
  );
}
