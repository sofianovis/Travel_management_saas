"use client";

import { CardCell, CardRow, CardTable, CardTableBody, CardTableHeader } from "@/components/data/CardTable";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Printer } from "lucide-react";
import { Pagination } from "@/components/data/Pagination";
import { TextField } from "@/components/form/TextField";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { TableHead } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api/client";
import { MONEY_KEYS, useApiAction, useCurrentShift, useShifts } from "@/lib/api/queries";
import type { CurrentShift } from "@/lib/api/types";
import { cashSchema } from "@/lib/forms/finance";
import { formatDateTime, formatMoney, subtractMoney } from "@/lib/format";
import { PAYMENT_METHOD_LABELS, TRANSACTION_CATEGORY_LABELS } from "@/lib/labels";
import { SELECTED_BRANCH_KEY } from "@/lib/session";
import { cn } from "cn";
import { SignedAmount, StatusBadge } from "./finance-utils";
import { ShiftPrint } from "./ShiftPrint";

/** The caller's till shift (open it, follow it, close it on a counted amount) and the shift history. */
export function ShiftDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[92dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>الصندوق اليومي (الوردية)</DialogTitle>
          <DialogDescription>كل حركة نقدية تسجلها وورديتك مفتوحة تُحسب في صندوقك.</DialogDescription>
        </DialogHeader>
        <Tabs defaultValue="current">
          <TabsList>
            <TabsTrigger value="current">ورديتي</TabsTrigger>
            <TabsTrigger value="history">السجل</TabsTrigger>
          </TabsList>
          <TabsContent value="current" className="pt-3">
            <Current />
          </TabsContent>
          <TabsContent value="history" className="pt-3">
            <History />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

/** Counted cash compared with what was expected. */
function Gap({ value }: { value: number }) {
  if (value === 0) return <span className="font-bold text-green-700">مطابق</span>;
  return (
    <span className={cn("font-bold whitespace-nowrap", value < 0 ? "text-red-600" : "text-orange-700")}>
      {value < 0 ? "عجز" : "فائض"} {formatMoney(Math.abs(value))}
    </span>
  );
}

function Current() {
  const { data: shift, isPending, isError } = useCurrentShift();
  if (isPending) return <Skeleton className="h-40 w-full" />;
  if (isError) return <p className="py-8 text-center text-muted-foreground">تعذر تحميل الوردية.</p>;
  return shift ? <OpenShift key={shift.id} shift={shift} /> : <StartShift />;
}

function StartShift() {
  const run = useApiAction();
  const { control, handleSubmit, formState } = useForm({
    resolver: zodResolver(cashSchema("المبلغ الافتتاحي")),
    defaultValues: { cash: "" },
  });

  const onSubmit = handleSubmit(async ({ cash }) => {
    // An admin working on one branch opens the till there; staff always use their own.
    const branchId = localStorage.getItem(SELECTED_BRANCH_KEY) ?? "";
    await run(() => api.post("/shifts/open", { startingCash: Number(cash), branchId }), { success: "تم فتح الوردية", invalidate: MONEY_KEYS });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="mx-auto max-w-sm space-y-4 rounded-xl border border-dashed p-6">
      <h3 className="text-center font-bold">ليست لديك وردية مفتوحة</h3>
      <TextField
        control={control}
        name="cash"
        label="النقود الموجودة في الدرج الآن (د.ج)"
        inputMode="decimal"
        dir="ltr"
        placeholder="0"
        autoComplete="off"
      />
      <Button type="submit" className="w-full" disabled={formState.isSubmitting}>
        {formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden />} فتح وردية
      </Button>
    </form>
  );
}

function OpenShift({ shift }: { shift: CurrentShift }) {
  const run = useApiAction();
  const [printing, setPrinting] = useState(false);
  const { control, handleSubmit, formState } = useForm({
    resolver: zodResolver(cashSchema("المبلغ المعدود")),
    defaultValues: { cash: "" },
  });
  const counted = useWatch({ control, name: "cash" }).trim();

  const onSubmit = handleSubmit(async ({ cash }) => {
    await run(() => api.patch(`/shifts/${shift.id}/close`, { actualEndingCash: Number(cash) }), {
      success: "تم إغلاق الوردية",
      invalidate: MONEY_KEYS,
    });
  });

  return (
    <div className="space-y-5">
      <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-5">
        <Figure label="فُتحت في" value={formatDateTime(shift.openedAt)} />
        <Figure label="المبلغ الافتتاحي" value={formatMoney(shift.startingCash)} />
        <Figure label="دخل نقداً" value={formatMoney(shift.cashIn)} tone="text-green-700" />
        <Figure label="خرج نقداً" value={formatMoney(shift.cashOut)} tone="text-red-700" />
        <Figure label="المتوقع في الدرج" value={formatMoney(shift.expectedCash)} />
      </dl>

      <form onSubmit={onSubmit} noValidate className="space-y-3 rounded-xl bg-muted p-4">
        <TextField
          control={control}
          name="cash"
          label="المبلغ الذي عددته في الدرج (د.ج)"
          inputMode="decimal"
          dir="ltr"
          placeholder="0"
          autoComplete="off"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm" aria-live="polite">
            {counted !== "" && Number.isFinite(Number(counted)) && (
              <>
                مقارنة بالمتوقع: <Gap value={subtractMoney(Number(counted), shift.expectedCash)} />
              </>
            )}
          </p>
          <Button type="submit" variant="destructive" disabled={formState.isSubmitting}>
            {formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden />} إغلاق الوردية
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">بعد الإغلاق لا يمكن تغيير حركات الوردية.</p>
      </form>

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="font-bold text-gray-800">حركات الوردية ({shift.financeTransactions.length})</h3>
          <Button size="sm" variant="outline" onClick={() => setPrinting(true)}>
            <Printer aria-hidden /> طباعة
          </Button>
        </div>
        {shift.financeTransactions.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">لم تُسجل أي حركة بعد.</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {shift.financeTransactions.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
                <span dir="ltr" className="shrink-0 font-mono text-xs text-gray-500">
                  {t.reference}
                </span>
                <span className="min-w-0 flex-1">
                  {TRANSACTION_CATEGORY_LABELS[t.category]} · {PAYMENT_METHOD_LABELS[t.method]}
                </span>
                {t.status !== "confirmed" && <StatusBadge status={t.status} />}
                <SignedAmount type={t.type} status={t.status} amount={t.amount} />
              </li>
            ))}
          </ul>
        )}
      </section>
      {printing && <ShiftPrint shift={shift} onDone={() => setPrinting(false)} />}
    </div>
  );
}

function Figure({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-lg border p-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("font-bold", tone)}>{value}</dd>
    </div>
  );
}

function History() {
  const [page, setPage] = useState(1);
  const { data, isFetching, isError } = useShifts(page);
  if (isError) return <p className="py-8 text-center text-muted-foreground">تعذر تحميل السجل.</p>;
  if (!data) return <Skeleton className="h-40 w-full" />;
  if (data.total === 0) return <p className="py-8 text-center text-muted-foreground">لا توجد ورديات بعد.</p>;

  return (
    <div className={cn(isFetching && "opacity-60")}>
      <CardTable>
        <CardTableHeader>
          <TableHead>المسؤول</TableHead>
          <TableHead>الفتح</TableHead>
          <TableHead>الإغلاق</TableHead>
          <TableHead>المتوقع</TableHead>
          <TableHead>المعدود</TableHead>
          <TableHead>الفارق</TableHead>
        </CardTableHeader>
        <CardTableBody>
          {data.items.map((s) => (
            <CardRow key={s.id}>
              <CardCell layout="title">
                <p className="font-bold">{s.user?.name ?? "—"}</p>
                {s.branch && <p className="text-xs text-gray-500">{s.branch.name}</p>}
              </CardCell>
              <CardCell label="الفتح">{formatDateTime(s.openedAt)}</CardCell>
              <CardCell label="الإغلاق">
                {s.closedAt ? (
                  formatDateTime(s.closedAt)
                ) : (
                  <Badge variant="outline" className="border-green-200 bg-green-50 text-green-700">
                    مفتوحة
                  </Badge>
                )}
              </CardCell>
              <CardCell label="المتوقع">{s.expectedEndingCash === null ? "—" : formatMoney(s.expectedEndingCash)}</CardCell>
              <CardCell label="المعدود">{s.actualEndingCash === null ? "—" : formatMoney(s.actualEndingCash)}</CardCell>
              <CardCell label="الفارق">{s.discrepancy === null ? "—" : <Gap value={s.discrepancy} />}</CardCell>
            </CardRow>
          ))}
        </CardTableBody>
      </CardTable>
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPageChange={setPage} />
    </div>
  );
}
