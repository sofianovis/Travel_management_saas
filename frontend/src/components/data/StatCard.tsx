import type { ReactNode } from "react";
import { useTranslations } from "use-intl";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "cn";

const COLUMNS = {
  /** Short counts: two beside each other fit on a phone. */
  counts: "grid-cols-2 @4xl/stats:grid-cols-4",
  2: "@md/stats:grid-cols-2",
  3: "@xl/stats:grid-cols-3",
  4: "@md/stats:grid-cols-2 @4xl/stats:grid-cols-4",
  /** Three cards, then a wider one that holds several amounts. */
  "3+wide": "@md/stats:grid-cols-2 @4xl/stats:grid-cols-[1fr_1fr_1fr_1.5fr]",
} as const;

/**
 * The number cards on top of a page. Their columns follow the room beside the
 * menu, not the width of the screen, so that an amount is never cut.
 */
export function StatGrid({ columns, className, children }: { columns: keyof typeof COLUMNS; className?: string; children: ReactNode }) {
  return (
    <div className={cn("@container/stats mb-8", className)}>
      <div className={cn("grid grid-cols-1 gap-4 @7xl/stats:gap-6", COLUMNS[columns])}>{children}</div>
    </div>
  );
}

/** One number on top of a page: icon, label and value (a placeholder while it loads). Put them in a StatGrid. */
export function StatCard({
  icon,
  label,
  value,
  tone,
  note,
  failed = false,
}: {
  icon: ReactNode;
  label: string;
  value?: number | string;
  /** Icon colours, e.g. "bg-blue-50 text-blue-600". */
  tone: string;
  /** A line under the value. */
  note?: ReactNode;
  /** The number could not be read: says so instead of waiting for ever. */
  failed?: boolean;
}) {
  const t = useTranslations("common.reading");
  return (
    <div className="@container/card rounded-2xl border border-gray-100 bg-card shadow-sm">
      {/* Beside the icon when there is room for the whole number, else under it. */}
      <div className="flex h-full flex-col gap-3 p-4 @[13.5rem]/card:flex-row @[13.5rem]/card:flex-wrap @[13.5rem]/card:items-center @[18rem]/card:gap-4 @[18rem]/card:p-6">
        <div className={cn("w-fit rounded-xl p-2.5 @[18rem]/card:p-4 [&_svg]:size-5 @[18rem]/card:[&_svg]:size-6", tone)}>{icon}</div>
        <div className="grow">
          {/* Takes the width of the number, or of what is left: it never pushes the number away from the icon. */}
          <p className="mb-1 w-0 min-w-full text-sm text-muted-foreground">{label}</p>
          {value === undefined && failed ? (
            <p className="w-0 min-w-full text-sm text-muted-foreground">{t("noNumber")}</p>
          ) : value === undefined ? (
            <Skeleton className="h-8 w-12" />
          ) : (
            <p className="text-xl font-bold whitespace-nowrap text-gray-900 @[18rem]/card:text-2xl">{value}</p>
          )}
          {note && <p className="mt-1 w-0 min-w-full text-xs text-muted-foreground empty:hidden">{note}</p>}
        </div>
      </div>
    </div>
  );
}
