import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { useTranslations } from "use-intl";
import { Skeleton } from "@/components/ui/skeleton";
import type { Debt, OverviewPeriod } from "@/lib/api/types";
import { businessToday } from "@/lib/format";
import { cn } from "cn";
import { ReadFailed } from "@/components/data/ReadFailed";

/** In the order of the buttons; named in "dashboard.periods". */
export const PERIODS: readonly OverviewPeriod[] = ["all", "month", "week", "today"];

/** First day of the period; undefined means no limit. Weeks start on Sunday, as in the API's periodStart. */
function periodStart(period: OverviewPeriod, today: string): string | undefined {
  if (period === "all") return undefined;
  if (period === "today") return today;
  if (period === "month") return `${today.slice(0, 7)}-01`;
  const day = new Date(`${today}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - day.getUTCDay());
  return day.toISOString().slice(0, 10);
}

/** Whether a timestamp falls in the period, counted in Algerian days. */
export function periodFilter(period: OverviewPeriod): (timestamp: string) => boolean {
  const start = periodStart(period, businessToday());
  return (timestamp) => start === undefined || businessToday(new Date(timestamp)) >= start;
}

export interface CustomerDebt {
  key: string;
  name: string;
  phone: string | null;
  debt: number;
  /** The part of it that is late. */
  late: number;
}

/** Debts per customer (or per typed name and phone without a file): the most late first, then the largest. Added up in centimes. */
export function debtsByCustomer(debts: Debt[]): CustomerDebt[] {
  const centimes = new Map<string, CustomerDebt>();
  for (const d of debts) {
    const key = d.customerId ?? `${d.customerName}|${d.phone ?? ""}`;
    const before = centimes.get(key);
    const debt = (before?.debt ?? 0) + Math.round(d.remaining * 100);
    const late = (before?.late ?? 0) + Math.round((d.late?.amount ?? 0) * 100);
    centimes.set(key, { key, name: d.customerName, phone: d.phone, debt, late });
  }
  return [...centimes.values()].map((c) => ({ ...c, debt: c.debt / 100, late: c.late / 100 })).sort((a, b) => b.late - a.late || b.debt - a.debt);
}

/** The link under a list, to all of it. */
export const MORE_LINK = "mt-auto block pt-4 text-center text-sm font-bold text-blue-700";

/** "today", "tomorrow" or "in 5 days". */
export function useDaysAhead(): (days: number) => string {
  const t = useTranslations("dashboard.ahead");
  return (days) => (days <= 0 ? t("today") : days === 1 ? t("tomorrow") : t("days", { days }));
}

/** How many are in a list, beside its title; nothing for none. */
export const CountBadge = ({ count, tone }: { count?: number; tone: string }) =>
  count ? <span className={cn("min-w-7 rounded-full px-2 py-0.5 text-center text-sm font-bold", tone)}>{count}</span> : null;

/** A titled block of the dashboard. */
export function Panel({
  title,
  icon: Icon,
  tone = "text-gray-500",
  aside,
  className,
  children,
}: {
  title: string;
  icon: LucideIcon;
  tone?: string;
  /** Beside the title. */
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className={cn("flex flex-col rounded-2xl border border-gray-100 bg-card p-5 shadow-sm md:p-6", className)}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 className="flex items-center gap-2 text-lg font-bold text-gray-900">
          <Icon aria-hidden className={cn("size-5 shrink-0", tone)} /> {title}
        </h2>
        {aside && <div className="flex items-center gap-2">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

/** In place of a list that is loading, failed or empty; nothing when it has rows. */
export function PanelStatus({ query, empty }: { query: { data?: readonly unknown[]; isError: boolean }; empty: string }) {
  const t = useTranslations("dashboard");
  if (query.data?.length) return null;
  if (!query.data && !query.isError) return <Skeleton className="h-32 w-full" />;
  if (!query.data) return <ReadFailed>{t("loadFailed")}</ReadFailed>;
  return <p className="py-8 text-center text-sm text-muted-foreground">{empty}</p>;
}
