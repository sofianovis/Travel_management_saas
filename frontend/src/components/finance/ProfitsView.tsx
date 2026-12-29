"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, Printer, TrendingUp, TriangleAlert } from "lucide-react";
import { useTranslations } from "use-intl";
import { useCan } from "@/components/shell/SessionContext";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useProfitReport } from "@/lib/api/queries";
import type { ProfitGroup, ProfitLine, ProfitReport } from "@/lib/api/types";
import { PROFIT_GROUPS } from "@/lib/api/values";
import { profitTone, profitTrust } from "@/lib/finance/profit";
import { businessToday } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { cn } from "cn";
import { BranchShown } from "@/components/data/BranchShown";
import { CardCell, CardRow, CardTable, CardTableBody, CardTableHeader } from "@/components/data/CardTable";
import { TableHead } from "@/components/ui/table";
import { DateFilter } from "@/components/data/DateFilter";
import { ReadFailed } from "@/components/data/ReadFailed";
import { reportPeriods } from "./finance-utils";
import { ProfitPrint } from "./ProfitPrint";
import { useLineName, useProfitTexts, useServiceName } from "./profit-utils";
import { packageHref } from "@/components/umrah/umrah-utils";

/**
 * Finance > Profits (phase 1, piece 4): what the bookings made in a period
 * sold and cost, then the period's result. Needs 'profit.view', like the API;
 * the branch is the one chosen at the top of the page.
 */
export function ProfitsView() {
  const t = useTranslations("finance.profits");
  const can = useCan();
  return (
    <div>
      <Button variant="ghost" size="sm" asChild className="mb-4">
        <Link href="/finance">
          <ArrowLeft aria-hidden className="rtl:rotate-180" /> {t("back")}
        </Link>
      </Button>
      <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-800">
        <TrendingUp className="text-gray-500" aria-hidden /> {t("title")}
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">{t("description")}</p>
      <BranchShown />
      <div className="mb-6" />
      {can("profit.view") ? <Profits /> : <p className="rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-800">{t("noRight")}</p>}
    </div>
  );
}

function Profits() {
  const t = useTranslations("finance.profits");
  const report = useTranslations("finance.report");
  const finance = useTranslations("finance");
  const money = useMoney();
  const periods = reportPeriods(businessToday());
  const [{ from, to }, setPeriod] = useState<{ from: string; to: string }>(periods[0]);
  const [group, setGroup] = useState<ProfitGroup>("service");
  const [printing, setPrinting] = useState(false);
  const valid = from !== "" && to !== "" && from <= to;
  const { data, isFetching, isError } = useProfitReport(from, to, group, valid);

  return (
    <div className="space-y-5">
      <div className="space-y-3 rounded-xl border bg-white p-4">
        <div className="flex flex-wrap items-center gap-2">
          {periods.map((p) => (
            <Button
              key={p.key}
              size="sm"
              variant={p.from === from && p.to === to ? "chosen" : "outline"}
              aria-pressed={p.from === from && p.to === to}
              onClick={() => setPeriod(p)}
            >
              {report(p.key)}
            </Button>
          ))}
          <DateFilter label={finance("filters.from")} value={from} onChange={(day) => setPeriod({ from: day, to })} />
          <DateFilter label={finance("filters.to")} value={to} onChange={(day) => setPeriod({ from, to: day })} />
          <Button size="sm" variant="outline" className="ms-auto" disabled={!data || !valid || isFetching} onClick={() => setPrinting(true)}>
            <Printer aria-hidden /> {report("print")}
          </Button>
        </div>
        <div role="group" aria-label={t("groupBy")} className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">{t("groupBy")}</span>
          {PROFIT_GROUPS.map((g) => (
            <Button key={g} size="sm" variant={g === group ? "secondary" : "ghost"} aria-pressed={g === group} onClick={() => setGroup(g)}>
              {t(`groups.${g}`)}
            </Button>
          ))}
        </div>
      </div>

      {!valid ? (
        <p role="alert" className="py-8 text-center text-sm text-destructive">
          {report("invalid")}
        </p>
      ) : isError && !data ? (
        <ReadFailed>{report("loadFailed")}</ReadFailed>
      ) : !data ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <div className={cn("space-y-5", isFetching && "opacity-60")}>
          <Figures report={data} />
          {data.pending.count > 0 && (
            <p className="rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-800">
              {t("pending", { count: data.pending.count, amount: money(data.pending.amount) })}
            </p>
          )}
          <Lines report={data} />
          <WithoutCost report={data} />
          <Result report={data} />
          <ul className="list-disc space-y-1 ps-5 text-xs text-muted-foreground">
            <li>{t("cancelledNote")}</li>
            <li>{t("umrahNote")}</li>
          </ul>
        </div>
      )}
      {printing && data && <ProfitPrint report={data} onDone={() => setPrinting(false)} />}
    </div>
  );
}

const FIGURE_TONE = { gain: "bg-green-50 text-green-800", loss: "bg-red-50 text-red-800", unsure: "bg-orange-50 text-orange-900" } as const;
const TEXT_TONE = { gain: undefined, loss: "text-red-700", unsure: "text-orange-800" } as const;
const lineTone = (line: ProfitLine) => TEXT_TONE[profitTone(profitTrust(line), line.profit)];

/** The four numbers on top: sales, cost, gross profit with its share, and the period's result. */
function Figures({ report }: { report: ProfitReport }) {
  const t = useTranslations("finance.profits");
  const money = useMoney();
  const { profitText, marginText } = useProfitTexts();
  const { total } = report;
  const tone = (value: number) => FIGURE_TONE[profitTone(profitTrust(total), value)];
  return (
    <dl className="grid grid-cols-2 gap-3 text-center lg:grid-cols-4">
      <Figure label={t("sales")} value={money(total.sales)} tone="bg-muted text-gray-900" />
      <Figure label={t("costs")} value={money(total.costs)} tone="bg-muted text-gray-900" />
      <Figure
        label={t("profit")}
        value={profitText(total)}
        hint={profitTrust(total) === "exact" ? marginText(total) : undefined}
        tone={tone(total.profit)}
      />
      <Figure label={t("result")} value={profitText(total, report.result)} tone={tone(report.result)} />
    </dl>
  );
}

function Figure({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone: string }) {
  return (
    <div className={cn("rounded-xl p-3", tone)}>
      <dt className="text-xs">{label}</dt>
      <dd className="text-lg font-bold">{value}</dd>
      {hint && <dd className="text-xs">{hint}</dd>}
    </div>
  );
}

/** The table: one line per service, programme, employee or branch, then the total. */
function Lines({ report }: { report: ProfitReport }) {
  const t = useTranslations("finance.profits");
  const money = useMoney();
  const { profitText, marginText } = useProfitTexts();
  const name = useLineName();
  if (report.lines.length === 0)
    return <p className="rounded-xl border bg-white py-8 text-center text-sm text-muted-foreground">{t("noBookings")}</p>;
  const cells = (line: ProfitLine) => (
    <>
      <CardCell label={t("bookings")}>{line.bookings}</CardCell>
      <CardCell label={t("sales")}>{money(line.sales)}</CardCell>
      <CardCell label={t("costs")}>{money(line.costs)}</CardCell>
      <CardCell label={t("profit")} className={cn("font-bold", lineTone(line))}>
        {profitText(line)}
      </CardCell>
      <CardCell label={t("margin")}>{marginText(line)}</CardCell>
    </>
  );
  return (
    <section className="overflow-clip rounded-xl border bg-white" aria-label={t("title")}>
      <CardTable>
        <CardTableHeader>
          {[t(`groups.${report.groupBy}`), t("bookings"), t("sales"), t("costs"), t("profit"), t("margin")].map((head) => (
            <TableHead key={head}>{head}</TableHead>
          ))}
        </CardTableHeader>
        <CardTableBody>
          {report.lines.map((line) => (
            <CardRow key={line.key ?? "none"}>
              <CardCell layout="title" className="font-medium whitespace-normal as-cards:font-bold">
                {name(report.groupBy, line)}
                {line.withoutCost > 0 && (
                  <span className="ms-2 rounded bg-orange-50 px-1.5 py-0.5 text-xs font-normal whitespace-nowrap text-orange-800">
                    {t("withoutCostBadge", { count: line.withoutCost })}
                  </span>
                )}
              </CardCell>
              {cells(line)}
            </CardRow>
          ))}
          <CardRow className="bg-muted font-bold">
            <CardCell layout="title">{t("total")}</CardCell>
            {cells(report.total)}
          </CardRow>
        </CardTableBody>
      </CardTable>
    </section>
  );
}

/** Bookings without a cost, largest first, each one a link to complete it. */
function WithoutCost({ report }: { report: ProfitReport }) {
  const t = useTranslations("finance.profits");
  const money = useMoney();
  const service = useServiceName();
  const { count, bookings } = report.withoutCost;
  if (count === 0) return null;
  return (
    <section className="rounded-xl border border-orange-200 bg-orange-50/60 p-4">
      <h2 className="flex items-center gap-2 text-sm font-bold text-orange-900">
        <TriangleAlert className="size-4" aria-hidden /> {t("withoutCostTitle", { count })}
      </h2>
      <p className="mt-1 text-xs text-orange-800">{t("withoutCostHelp")}</p>
      <ul className="mt-3 divide-y divide-orange-100 text-sm">
        {bookings.map((b) => (
          <li key={b.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
            <Link
              href={
                b.kind === "umrah" && b.packageId ? packageHref(b.packageId, { q: b.reference }) : `/bookings?q=${encodeURIComponent(b.reference)}`
              }
              className="font-mono text-blue-700 hover:underline"
              dir="ltr"
            >
              {b.reference}
            </Link>
            <span className="min-w-0 flex-1 truncate">
              {b.customerName} · {service(b.service)}
            </span>
            <span className="font-bold">{money(b.sales)}</span>
          </li>
        ))}
      </ul>
      {count > bookings.length && <p className="mt-2 text-xs text-orange-800">{t("withoutCostMore", { count: count - bookings.length })}</p>}
    </section>
  );
}

const RESULT_TONE = { ...TEXT_TONE, gain: "text-green-700" } as const;

/** From the gross profit to the period's result: other income in, the agency's expenses out. */
function Result({ report }: { report: ProfitReport }) {
  const t = useTranslations("finance.profits");
  const labels = useTranslations("labels");
  const money = useMoney();
  const { profitText } = useProfitTexts();
  const { total, otherIncome, expenses, supplierPayments } = report;
  return (
    <section className="rounded-xl border bg-white p-4">
      <h2 className="mb-3 font-bold text-gray-800">{t("resultTitle")}</h2>
      <div className="space-y-2 text-sm">
        <Step label={t("grossProfit")} value={profitText(total)} />
        {otherIncome.amount > 0 && (
          <Step label={t("otherIncome")} sign="+" value={money(otherIncome.amount)}>
            {otherIncome.categories.map((c) => (
              <Detail key={c.category} label={labels(`transactionCategory.${c.category}`)} value={money(c.amount)} />
            ))}
          </Step>
        )}
        {expenses.amount > 0 && (
          <Step label={t("expenses")} sign="−" value={money(expenses.amount)}>
            {expenses.categories.map((c) => (
              <Detail key={c.category} label={labels(`transactionCategory.${c.category}`)} value={money(c.amount)} />
            ))}
          </Step>
        )}
        <p className={cn("flex justify-between gap-2 border-t pt-2 text-base font-bold", RESULT_TONE[profitTone(profitTrust(total), report.result)])}>
          <span>{t("result")}</span>
          <span>{profitText(total, report.result)}</span>
        </p>
      </div>
      {supplierPayments.count > 0 && (
        <p className="mt-3 text-xs text-muted-foreground">
          {t("supplierPayments", { amount: money(supplierPayments.amount), count: supplierPayments.count })}
        </p>
      )}
    </section>
  );
}

/** One step from the gross profit to the result; `sign` says whether it adds or takes away. */
function Step({ label, value, sign, children }: { label: string; value: string; sign?: string; children?: ReactNode }) {
  return (
    <div>
      <p className="flex justify-between gap-2">
        <span>{label}</span>
        <span className="flex gap-1 font-bold">
          {sign && <span aria-hidden>{sign}</span>}
          <span>{value}</span>
        </span>
      </p>
      {children && <ul className="mt-1 space-y-0.5 ps-4 text-xs text-muted-foreground">{children}</ul>}
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <li className="flex justify-between gap-2">
      <span>{label}</span>
      <span>{value}</span>
    </li>
  );
}
