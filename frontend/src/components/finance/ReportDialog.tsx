"use client";

import { useState } from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useFinanceReport } from "@/lib/api/queries";
import type { FinanceReport, TransactionType } from "@/lib/api/types";
import { businessToday, formatMoney } from "@/lib/format";
import { PAYMENT_METHOD_LABELS, TRANSACTION_CATEGORY_LABELS } from "@/lib/labels";
import { cn } from "cn";
import { ReportPrint } from "./ReportPrint";

/** Ready-made periods, from today's date in Algeria. */
function presets(today: string) {
  const month = `${today.slice(0, 7)}-01`;
  const lastMonthEnd = new Date(Date.parse(month) - 86_400_000).toISOString().slice(0, 10);
  return [
    { label: "هذا الشهر", from: month, to: today },
    { label: "الشهر الماضي", from: `${lastMonthEnd.slice(0, 7)}-01`, to: lastMonthEnd },
    { label: "هذه السنة", from: `${today.slice(0, 4)}-01-01`, to: today },
  ];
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
  const periods = presets(businessToday());
  const [{ from, to }, setPeriod] = useState<{ from: string; to: string }>(periods[0]);
  const [printing, setPrinting] = useState(false);
  const valid = from !== "" && to !== "" && from <= to;
  const { data, isFetching, isError } = useFinanceReport(from, to, valid);

  return (
    <>
      <DialogHeader>
        <DialogTitle>التقرير المالي</DialogTitle>
        <DialogDescription>ما دخل وما خرج فعلاً خلال الفترة. الشيكات تُحسب يوم تحصيلها، ولا تُحسب الحركات الملغاة.</DialogDescription>
      </DialogHeader>

      <div className="flex flex-wrap items-center gap-2">
        {periods.map((p) => (
          <Button key={p.label} size="sm" variant={p.from === from && p.to === to ? "default" : "outline"} onClick={() => setPeriod(p)}>
            {p.label}
          </Button>
        ))}
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          من <Input type="date" value={from} onChange={(e) => setPeriod({ from: e.target.value, to })} className="h-8 w-36" />
        </label>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          إلى <Input type="date" value={to} onChange={(e) => setPeriod({ from, to: e.target.value })} className="h-8 w-36" />
        </label>
        <Button size="sm" variant="outline" className="ms-auto" disabled={!data || !valid || isFetching} onClick={() => setPrinting(true)}>
          <Printer aria-hidden /> طباعة
        </Button>
      </div>

      {!valid ? (
        <p role="alert" className="py-8 text-center text-sm text-destructive">
          اختر فترة صحيحة: تاريخ البداية قبل تاريخ النهاية.
        </p>
      ) : isError ? (
        <p className="py-8 text-center text-sm text-muted-foreground">تعذر تحميل التقرير.</p>
      ) : !data ? (
        <Skeleton className="h-48 w-full" />
      ) : (
        <div className={cn("space-y-5", isFetching && "opacity-60")}>
          <dl className="grid grid-cols-1 gap-3 text-center sm:grid-cols-3">
            <Total label="المقبوضات" value={data.income} tone="bg-green-50 text-green-800" />
            <Total label="المدفوعات" value={data.expense} tone="bg-red-50 text-red-800" />
            <Total label="الصافي" value={data.net} tone="bg-muted text-gray-900" />
          </dl>
          <div className="grid gap-5 sm:grid-cols-2">
            <Categories report={data} type="income" title="المقبوضات حسب التصنيف" />
            <Categories report={data} type="expense" title="المدفوعات حسب التصنيف" />
          </div>
          <Methods report={data} />
        </div>
      )}
      {printing && data && <ReportPrint report={data} onDone={() => setPrinting(false)} />}
    </>
  );
}

function Total({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className={cn("rounded-xl p-3", tone)}>
      <dt className="text-xs">{label}</dt>
      <dd className="text-lg font-bold">{formatMoney(value)}</dd>
    </div>
  );
}

function Categories({ report, type, title }: { report: FinanceReport; type: TransactionType; title: string }) {
  const rows = report.categories.filter((c) => c.type === type);
  return (
    <section>
      <h3 className="mb-2 text-sm font-bold text-gray-800">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">لا شيء في هذه الفترة.</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((c) => (
            <li key={c.category} className="text-sm">
              <p className="flex justify-between gap-2">
                <span>
                  {TRANSACTION_CATEGORY_LABELS[c.category]} <span className="text-xs text-muted-foreground">({c.count})</span>
                </span>
                <span className="font-bold">{formatMoney(c.amount)}</span>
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
  if (report.methods.length === 0) return null;
  return (
    <section className="overflow-x-auto">
      <h3 className="mb-2 text-sm font-bold text-gray-800">حسب طريقة الدفع</h3>
      <table className="w-full text-sm whitespace-nowrap">
        <thead className="text-xs text-muted-foreground">
          <tr className="border-b">
            {["الطريقة", "المقبوضات", "المدفوعات", "الصافي"].map((head) => (
              <th key={head} scope="col" className="py-2 pe-3 text-start font-medium">
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {report.methods.map((m) => (
            <tr key={m.method} className="border-b last:border-0">
              <td className="py-2 pe-3">{PAYMENT_METHOD_LABELS[m.method]}</td>
              <td className="py-2 pe-3">{formatMoney(m.income)}</td>
              <td className="py-2 pe-3">{formatMoney(m.expense)}</td>
              <td className="py-2 pe-3 font-bold">{formatMoney(m.net)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
