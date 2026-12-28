import { Activity } from "lucide-react";
import { useLocale, useTranslations } from "use-intl";
import type { FinanceOverview } from "@/lib/api/types";
import { dayFirst } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { Panel, PanelStatus } from "./dashboard-utils";

/**
 * What was collected on each of the last 7 days. One bar per line with its
 * amount written beside it, so nothing needs a mouse to be read, long amounts
 * fit on a phone, and screen readers get a plain list.
 */
export function RevenueChart({
  days,
  isError,
  alone,
}: {
  days?: FinanceOverview["days"];
  isError: boolean;
  /** Nothing beside it. */ alone: boolean;
}) {
  const t = useTranslations("dashboard.chart");
  const money = useMoney();
  const weekday = new Intl.DateTimeFormat(useLocale(), { weekday: "long", timeZone: "UTC" });
  // A day can end below zero, when more was refunded than received: no bar, but its amount shows.
  const max = Math.max(1, ...(days ?? []).map((d) => d.collected));
  return (
    <Panel title={t("title")} icon={Activity} className={alone ? "@2xl/page:col-span-full" : "@2xl/page:col-span-2"}>
      <PanelStatus query={{ data: days, isError }} empty={t("empty")} />
      {/* The columns are shared by every line (subgrid), so all bars use the same scale. */}
      <ul className="grid flex-1 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-4">
        {days?.map((d) => (
          <li key={d.date} className="col-span-full grid grid-cols-subgrid items-center text-sm">
            <span className="text-gray-700">
              <span className="capitalize">{weekday.format(new Date(`${d.date}T00:00:00Z`))}</span>{" "}
              <bdi className="text-xs whitespace-nowrap text-muted-foreground">{dayFirst(d.date.slice(5))}</bdi>
            </span>
            <span aria-hidden className="h-4 border-s border-gray-300">
              <span className="block h-full rounded-e bg-green-600" style={{ width: `${(Math.max(0, d.collected) / max) * 100}%` }} />
            </span>
            <span className="text-end font-bold text-gray-900">{money(d.collected)}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
