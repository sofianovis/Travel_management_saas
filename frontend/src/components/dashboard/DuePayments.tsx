"use client";

import Link from "next/link";
import { CalendarClock } from "lucide-react";
import { useTranslations } from "use-intl";
import { useDebts } from "@/lib/api/queries";
import { businessToday, isolatedDay } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { askedNow, debtGroups, type DebtFilter } from "@/lib/payments/due";
import { cn } from "cn";
import { Panel, PanelStatus } from "./dashboard-utils";

const SHOWN = 4;

const TILES = [
  { filter: "late", tone: "bg-red-50 text-red-800 hover:bg-red-100" },
  { filter: "soon", tone: "bg-orange-50 text-orange-800 hover:bg-orange-100" },
] as const satisfies ReadonlyArray<{ filter: DebtFilter; tone: string }>;

/** Who to call: payments that are late, then those due within a week. */
export function DuePayments() {
  const t = useTranslations("dashboard.due");
  const money = useMoney();
  const { data: debts, isError } = useDebts();
  const groups = debtGroups(debts ?? [], businessToday());
  // One booking can be in both. The API puts the most urgent first.
  const followed = debts?.filter((debt) => groups.late.debts.includes(debt) || groups.soon.debts.includes(debt));

  return (
    <Panel title={t("title")} icon={CalendarClock}>
      <PanelStatus query={{ data: followed, isError }} empty={t("empty")} />
      {followed && followed.length > 0 && (
        <>
          <div className="mb-2 grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-2">
            {TILES.map(({ filter, tone }) => (
              <Link
                key={filter}
                href={`/finance?open=debts&due=${filter}`}
                className={cn("rounded-xl p-3 text-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none", tone)}
              >
                <span className="block font-medium">{t(filter)}</span>
                <span className="my-0.5 block text-base font-bold">{money(groups[filter].amount)}</span>
                <span className="block">{t("bookings", { count: groups[filter].debts.length })}</span>
              </Link>
            ))}
          </div>
          <ul className="divide-y divide-gray-100">
            {followed.slice(0, SHOWN).map((debt) => {
              const asked = askedNow(debt);
              return (
                asked && (
                  <li key={debt.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                    <div className="min-w-0">
                      <p className="font-bold text-gray-900">{debt.customerName}</p>
                      <p className="text-xs text-gray-600">{t(asked.late ? "since" : "before", { date: isolatedDay(asked.dueOn) })}</p>
                    </div>
                    <p className={cn("shrink-0 font-bold", asked.late ? "text-red-700" : "text-orange-700")}>{money(asked.amount)}</p>
                  </li>
                )
              );
            })}
          </ul>
        </>
      )}
    </Panel>
  );
}
