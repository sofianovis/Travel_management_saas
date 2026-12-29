import type { ReactNode } from "react";
import { useTranslations } from "use-intl";
import type { DueSummary } from "@/lib/api/types";
import { businessToday, dayFirst } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { isDueSoon } from "@/lib/payments/due";
import { cn } from "cn";

/** Kept in its own direction, and never cut at the end of a line. */
const day = (date: ReactNode) => <bdi className="whitespace-nowrap">{date}</bdi>;

/** In a table, beside what is above them when there is room, for lower rows. Put them in a LINE. */
export const LINE = "as-table:flex as-table:flex-wrap as-table:items-center as-table:gap-x-2";

/**
 * Under what is left to pay on a booking: what is late, and what comes next.
 * The amount is only repeated when it is a part of what is left.
 */
export function DueLines({ late, next, remaining, className }: DueSummary & { remaining: number; className?: string }) {
  const t = useTranslations("payments.lines");
  const money = useMoney();
  const wrap = cn("mt-1 max-w-44 text-xs whitespace-normal as-cards:max-w-none as-table:mt-0 as-table:max-w-56", className);
  const line = (part: "late" | "next", amount: number, date: string) =>
    amount === remaining ? t.rich(`${part}Whole`, { date: dayFirst(date), day }) : t.rich(part, { amount: money(amount), date: dayFirst(date), day });
  return (
    <>
      {late && <p className={cn(wrap, "font-medium text-red-700")}>{line("late", late.amount, late.since)}</p>}
      {next && (
        <p className={cn(wrap, isDueSoon(next.dueOn, businessToday()) ? "font-medium text-orange-700" : "text-gray-600")}>
          {line("next", next.amount, next.dueOn)}
        </p>
      )}
    </>
  );
}
