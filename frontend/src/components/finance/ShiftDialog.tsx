"use client";

import { CardCell, CardRow, CardTable, CardTableBody, CardTableHeader } from "@/components/data/CardTable";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "use-intl";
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
import { formatDateTime, subtractMoney } from "@/lib/format";
import { tr } from "@/lib/i18n/browser";
import { useMoney } from "@/lib/i18n/use-money";
import { SELECTED_BRANCH_KEY } from "@/lib/session";
import { cn } from "cn";
import { SignedAmount, StatusBadge } from "./finance-utils";
import { ShiftPrint } from "./ShiftPrint";

/** The caller's till shift (open it, follow it, close it on a counted amount) and the shift history. */
export function ShiftDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations("finance.shift");
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[92dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <Tabs defaultValue="current">
          <TabsList>
            <TabsTrigger value="current">{t("mine")}</TabsTrigger>
            <TabsTrigger value="history">{t("history")}</TabsTrigger>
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
  const t = useTranslations("finance.shift");
  const money = useMoney();
  if (value === 0) return <span className="font-bold text-green-700">{t("even")}</span>;
  return (
    <span className={cn("font-bold whitespace-nowrap", value < 0 ? "text-red-600" : "text-orange-700")}>
      {t(value < 0 ? "short" : "over", { amount: money(Math.abs(value)) })}
    </span>
  );
}

function Current() {
  const t = useTranslations("finance.shift");
  const { data: shift, isPending, isError } = useCurrentShift();
  if (isPending) return <Skeleton className="h-40 w-full" />;
  if (isError) return <p className="py-8 text-center text-muted-foreground">{t("loadFailed")}</p>;
  return shift ? <OpenShift key={shift.id} shift={shift} /> : <StartShift />;
}

function StartShift() {
  const t = useTranslations("finance.shift");
  const run = useApiAction();
  const { control, handleSubmit, formState } = useForm({
    resolver: zodResolver(cashSchema(() => tr("finance.shift.startingCash"))),
    defaultValues: { cash: "" },
  });

  const onSubmit = handleSubmit(async ({ cash }) => {
    // An admin working on one branch opens the till there; staff always use their own.
    const branchId = localStorage.getItem(SELECTED_BRANCH_KEY) ?? "";
    await run(() => api.post("/shifts/open", { startingCash: Number(cash), branchId }), { success: t("openedDone"), invalidate: MONEY_KEYS });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="mx-auto max-w-sm space-y-4 rounded-xl border border-dashed p-6">
      <h3 className="text-center font-bold">{t("none")}</h3>
      <TextField control={control} name="cash" label={t("startingLabel")} inputMode="decimal" dir="ltr" placeholder="0" autoComplete="off" />
      <Button type="submit" className="w-full" disabled={formState.isSubmitting}>
        {formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden />} {t("open")}
      </Button>
    </form>
  );
}

function OpenShift({ shift }: { shift: CurrentShift }) {
  const t = useTranslations("finance.shift");
  const labels = useTranslations("labels");
  const money = useMoney();
  const run = useApiAction();
  const [printing, setPrinting] = useState(false);
  const { control, handleSubmit, formState } = useForm({
    resolver: zodResolver(cashSchema(() => tr("finance.shift.countedCash"))),
    defaultValues: { cash: "" },
  });
  const counted = useWatch({ control, name: "cash" }).trim();

  const onSubmit = handleSubmit(async ({ cash }) => {
    await run(() => api.patch(`/shifts/${shift.id}/close`, { actualEndingCash: Number(cash) }), {
      success: t("closedDone"),
      invalidate: MONEY_KEYS,
    });
  });

  return (
    <div className="space-y-5">
      <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-5">
        <Figure label={t("openedAt")} value={formatDateTime(shift.openedAt)} />
        <Figure label={t("startingCash")} value={money(shift.startingCash)} />
        <Figure label={t("cashIn")} value={money(shift.cashIn)} tone="text-green-700" />
        <Figure label={t("cashOut")} value={money(shift.cashOut)} tone="text-red-700" />
        <Figure label={t("expected")} value={money(shift.expectedCash)} />
      </dl>

      <form onSubmit={onSubmit} noValidate className="space-y-3 rounded-xl bg-muted p-4">
        <TextField control={control} name="cash" label={t("countedLabel")} inputMode="decimal" dir="ltr" placeholder="0" autoComplete="off" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm" aria-live="polite">
            {counted !== "" &&
              Number.isFinite(Number(counted)) &&
              t.rich("compare", { gap: () => <Gap value={subtractMoney(Number(counted), shift.expectedCash)} /> })}
          </p>
          <Button type="submit" variant="destructive" disabled={formState.isSubmitting}>
            {formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden />} {t("close")}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">{t("closeHelp")}</p>
      </form>

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="font-bold text-gray-800">{t("entries", { count: shift.financeTransactions.length })}</h3>
          <Button size="sm" variant="outline" onClick={() => setPrinting(true)}>
            <Printer aria-hidden /> {t("print")}
          </Button>
        </div>
        {shift.financeTransactions.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">{t("noEntries")}</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {shift.financeTransactions.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
                <span dir="ltr" className="shrink-0 font-mono text-xs text-gray-500">
                  {e.reference}
                </span>
                <span className="min-w-0 flex-1">
                  {labels(`transactionCategory.${e.category}`)} · {labels(`paymentMethod.${e.method}`)}
                </span>
                {e.status !== "confirmed" && <StatusBadge status={e.status} />}
                <SignedAmount type={e.type} status={e.status} amount={e.amount} />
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
  const t = useTranslations("finance.shift");
  const money = useMoney();
  const [page, setPage] = useState(1);
  const { data, isFetching, isError } = useShifts(page);
  if (isError) return <p className="py-8 text-center text-muted-foreground">{t("historyFailed")}</p>;
  if (!data) return <Skeleton className="h-40 w-full" />;
  if (data.total === 0) return <p className="py-8 text-center text-muted-foreground">{t("noHistory")}</p>;

  return (
    <div className={cn(isFetching && "opacity-60")}>
      <CardTable>
        <CardTableHeader>
          <TableHead>{t("user")}</TableHead>
          <TableHead>{t("opening")}</TableHead>
          <TableHead>{t("closing")}</TableHead>
          <TableHead>{t("expectedShort")}</TableHead>
          <TableHead>{t("countedShort")}</TableHead>
          <TableHead>{t("gap")}</TableHead>
        </CardTableHeader>
        <CardTableBody>
          {data.items.map((s) => (
            <CardRow key={s.id}>
              <CardCell layout="title">
                <p className="font-bold">{s.user?.name ?? "—"}</p>
                {s.branch && <p className="text-xs text-gray-500">{s.branch.name}</p>}
              </CardCell>
              <CardCell label={t("opening")}>{formatDateTime(s.openedAt)}</CardCell>
              <CardCell label={t("closing")}>
                {s.closedAt ? (
                  formatDateTime(s.closedAt)
                ) : (
                  <Badge variant="outline" className="border-green-200 bg-green-50 text-green-700">
                    {t("stillOpen")}
                  </Badge>
                )}
              </CardCell>
              <CardCell label={t("expectedShort")}>{s.expectedEndingCash === null ? "—" : money(s.expectedEndingCash)}</CardCell>
              <CardCell label={t("countedShort")}>{s.actualEndingCash === null ? "—" : money(s.actualEndingCash)}</CardCell>
              <CardCell label={t("gap")}>{s.discrepancy === null ? "—" : <Gap value={s.discrepancy} />}</CardCell>
            </CardRow>
          ))}
        </CardTableBody>
      </CardTable>
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPageChange={setPage} />
    </div>
  );
}
