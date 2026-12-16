"use client";

import { useState } from "react";
import { useTranslations } from "use-intl";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useFinanceReport } from "@/lib/api/queries";
import type { FinanceReport, TransactionType } from "@/lib/api/types";
import { businessToday } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { cn } from "cn";
import { ReportPrint } from "./ReportPrint";

/** Ready-made periods, from today's date in Algeria. */
function presets(today: string) {
  const month = `${today.slice(0, 7)}-01`;
  const lastMonthEnd = new Date(Date.parse(month) - 86_400_000).toISOString().slice(0, 10);
  return [
    { key: "thisMonth", from: month, to: today },
    { key: "lastMonth", from: `${lastMonthEnd.slice(0, 7)}-01`, to: lastMonthEnd },
    { key: "thisYear", from: `${today.slice(0, 4)}-01-01`, to: today },
  ] as const;
}

/** Cash report for agency admins: money in and out over a period, by category and by payment method. */
export function ReportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-3xl">{open && <Report />}</DialogContent>
    </Dialog>
  );
}

function Report() {
  const t = useTranslations("finance.report");
  const finance = useTranslations("finance");
  const periods = presets(businessToday());
  const [{ from, to }, setPeriod] = useState<{ from: string; to: string }>(periods[0]);
  const [printing, setPrinting] = useState(false);
  const valid = from !== "" && to !== "" && from <= to;
  const { data, isFetching, isError } = useFinanceReport(from, to, valid);

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("title")}</DialogTitle>
        <DialogDescription>{t("description")}</DialogDescription>
      </DialogHeader>

      <div className="flex flex-wrap items-center gap-2">
        {periods.map((p) => (
          <Button key={p.key} size="sm" variant={p.from === from && p.to === to ? "default" : "outline"} onClick={() => setPeriod(p)}>
            {t(p.key)}
          </Button>
        ))}
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          {finance("filters.from")} <Input type="date" value={from} onChange={(e) => setPeriod({ from: e.target.value, to })} className="h-8 w-36" />
        </label>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          {finance("filters.to")} <Input type="date" value={to} onChange={(e) => setPeriod({ from, to: e.target.value })} className="h-8 w-36" />
        </label>
        <Button size="sm" variant="outline" className="ms-auto" disabled={!data || !valid || isFetching} onClick={() => setPrinting(true)}>
          <Printer aria-hidden /> {t("print")}
        </Button>
      </div>

      {!valid ? (
        <p role="alert" className="py-8 text-center text-sm text-destructive">
          {t("invalid")}
        </p>
      ) : isError ? (
        <p className="py-8 text-center text-sm text-muted-foreground">{t("loadFailed")}</p>
      ) : !data ? (
        <Skeleton className="h-48 w-full" />
      ) : (
        <div className={cn("space-y-5", isFetching && "opacity-60")}>
          <dl className="grid grid-cols-1 gap-3 text-center sm:grid-cols-3">
            <Total label={finance("income")} value={data.income} tone="bg-green-50 text-green-800" />
            <Total label={finance("expense")} value={data.expense} tone="bg-red-50 text-red-800" />
            <Total label={finance("net")} value={data.net} tone="bg-muted text-gray-900" />
          </dl>
          <div className="grid gap-5 sm:grid-cols-2">
            <Categories report={data} type="income" title={t("incomeBy")} />
            <Categories report={data} type="expense" title={t("expenseBy")} />
          </div>
          <Methods report={data} />
        </div>
      )}
      {printing && data && <ReportPrint report={data} onDone={() => setPrinting(false)} />}
    </>
  );
}

function Total({ label, value, tone }: { label: string; value: number; tone: string }) {
  const money = useMoney();
  return (
    <div className={cn("rounded-xl p-3", tone)}>
      <dt className="text-xs">{label}</dt>
      <dd className="text-lg font-bold">{money(value)}</dd>
    </div>
  );
}

function Categories({ report, type, title }: { report: FinanceReport; type: TransactionType; title: string }) {
  const t = useTranslations("finance.report");
  const labels = useTranslations("labels");
  const money = useMoney();
  const rows = report.categories.filter((c) => c.type === type);
  return (
    <section>
      <h3 className="mb-2 text-sm font-bold text-gray-800">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("nothing")}</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((c) => (
            <li key={c.category} className="text-sm">
              <p className="flex justify-between gap-2">
                <span>
                  {labels(`transactionCategory.${c.category}`)} <span className="text-xs text-muted-foreground">({c.count})</span>
                </span>
                <span className="font-bold">{money(c.amount)}</span>
              </p>
              <div aria-hidden className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                <div
                  className={cn("h-full rounded-full", type === "income" ? "bg-green-500" : "bg-red-400")}
                  style={{ width: `${(c.amount / report[type]) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Methods({ report }: { report: FinanceReport }) {
  const t = useTranslations("finance.report");
  const finance = useTranslations("finance");
  const labels = useTranslations("labels");
  const money = useMoney();
  if (report.methods.length === 0) return null;
  return (
    // Focusable: on a phone the table scrolls sideways, also with the keyboard.
    <section className="overflow-x-auto" tabIndex={0} aria-label={t("byMethod")}>
      <h3 className="mb-2 text-sm font-bold text-gray-800">{t("byMethod")}</h3>
      <table className="w-full text-sm whitespace-nowrap">
        <thead className="text-xs text-muted-foreground">
          <tr className="border-b">
            {[t("method"), finance("income"), finance("expense"), finance("net")].map((head) => (
              <th key={head} scope="col" className="py-2 pe-3 text-start font-medium">
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {report.methods.map((m) => (
            <tr key={m.method} className="border-b last:border-0">
              <td className="py-2 pe-3">{labels(`paymentMethod.${m.method}`)}</td>
              <td className="py-2 pe-3">{money(m.income)}</td>
              <td className="py-2 pe-3">{money(m.expense)}</td>
              <td className="py-2 pe-3 font-bold">{money(m.net)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
