"use client";

import { CardCell, CardRow, CardTable, CardTableBody, CardTableHeader } from "@/components/data/CardTable";
import { DayTime } from "@/components/data/Day";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "use-intl";
import { CheckCircle, Loader2, Printer } from "lucide-react";
import { Pagination } from "@/components/data/Pagination";
import { ReadFailed } from "@/components/data/ReadFailed";
import { TextField } from "@/components/form/TextField";
import { OpenTillForm } from "@/components/payments/OpenTill";
import { useCan } from "@/components/shell/SessionContext";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { TableHead } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTyped } from "@/components/ui/window-guard";
import { MONEY_KEYS, useApiAction, useCurrentShift, useShifts } from "@/lib/api/queries";
import type { ShiftDetail, ShiftEntry } from "@/lib/api/types";
import { closeTillSchema, type CloseTillValues } from "@/lib/forms/finance";
import { formatDateTime, isolated, subtractMoney } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { cn } from "cn";
import { cancelledIn, SignedAmount, StatusBadge } from "./finance-utils";
import { SavedShiftPrint, ShiftPrint } from "./ShiftPrint";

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
  const { data: shift, isPending } = useCurrentShift();
  // Just closed: stays on screen to be printed and signed.
  const [closed, setClosed] = useState<ShiftDetail | null>(null);
  if (closed) return <ClosedShift shift={closed} onNew={() => setClosed(null)} />;
  if (isPending) return <Skeleton className="h-40 w-full" />;
  // A later read that fails leaves the till on screen, with what is being typed to close it.
  if (shift === undefined) return <ReadFailed>{t("loadFailed")}</ReadFailed>;
  if (shift) return <OpenShift key={shift.id} shift={shift} onClosed={setClosed} />;
  return (
    <div className="mx-auto max-w-sm space-y-4 rounded-xl border border-dashed p-6">
      <h3 className="text-center font-bold">{t("none")}</h3>
      <OpenTillForm />
    </div>
  );
}

function OpenShift({ shift, onClosed }: { shift: ShiftDetail; onClosed: (shift: ShiftDetail) => void }) {
  const t = useTranslations("finance.shift");
  const [printing, setPrinting] = useState(false);
  return (
    <div className="space-y-5">
      <Figures shift={shift} />
      <CloseTill shift={shift} onClosed={onClosed} />
      <Entries entries={shift.financeTransactions} onPrint={() => setPrinting(true)} printLabel={t("print")} />
      {printing && <ShiftPrint shift={shift} onDone={() => setPrinting(false)} />}
    </div>
  );
}

function ClosedShift({ shift, onNew }: { shift: ShiftDetail; onNew: () => void }) {
  const t = useTranslations("finance.shift");
  const [printing, setPrinting] = useState(false);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-green-200 bg-green-50 p-4">
        <p role="status" className="flex items-center gap-2 font-bold text-green-800">
          <CheckCircle aria-hidden className="size-5" /> {t("closedTitle")}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={onNew}>
            {t("another")}
          </Button>
          <Button onClick={() => setPrinting(true)}>
            <Printer aria-hidden /> {t("printSheet")}
          </Button>
        </div>
      </div>
      <Figures shift={shift} />
      <Entries entries={shift.financeTransactions} />
      {printing && <ShiftPrint shift={shift} onDone={() => setPrinting(false)} />}
    </div>
  );
}

/**
 * What was counted, against what is expected. A gap needs its reason, and the
 * amounts are shown once more before closing for good. An entry recorded
 * meanwhile (another tab) makes the API refuse: the new amount then shows here.
 */
function CloseTill({ shift, onClosed }: { shift: ShiftDetail; onClosed: (shift: ShiftDetail) => void }) {
  const t = useTranslations("finance.shift");
  const common = useTranslations("common");
  const money = useMoney();
  const run = useApiAction();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const { control, handleSubmit, getValues, formState } = useForm<CloseTillValues>({
    resolver: zodResolver(closeTillSchema(shift.expectedCash)),
    defaultValues: { cash: "", reason: "" },
  });
  useTyped(formState.isDirty, busy);
  const [cash, reason] = useWatch({ control, name: ["cash", "reason"] });
  const counted = cash.trim() === "" || !(Number(cash) >= 0) ? null : Number(cash);
  const gap = counted === null ? null : subtractMoney(counted, shift.expectedCash);

  const close = async () => {
    setBusy(true);
    const values = getValues();
    const body = { actualEndingCash: Number(values.cash), expectedCash: shift.expectedCash, gapReason: gap ? values.reason.trim() : "" };
    const result = await run((save) => save.patch<ShiftDetail>(`/shifts/${shift.id}/close`, body), {
      success: t("closedDone"),
      invalidate: MONEY_KEYS,
    });
    setBusy(false);
    setAsking(false);
    if (result.ok) onClosed(result.data);
  };

  return (
    <>
      <form onSubmit={handleSubmit(() => setAsking(true))} noValidate className="space-y-3 rounded-xl bg-muted p-4">
        <TextField control={control} name="cash" required label={t("countedLabel")} amount="words" />
        {gap !== null && gap !== 0 && (
          <TextField control={control} name="reason" required label={t("reason")} placeholder={t("reasonHint")} maxLength={500} autoComplete="off" />
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm" aria-live="polite">
            {gap !== null && t.rich("compare", { gap: () => <Gap value={gap} /> })}
          </p>
          <Button type="submit" variant="destructive">
            {t("close")}
          </Button>
        </div>
      </form>

      <AlertDialog open={asking} onOpenChange={(open) => !busy && setAsking(open)}>
        <AlertDialogContent className="data-[size=default]:sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>{t("confirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("closeHelp")}</AlertDialogDescription>
          </AlertDialogHeader>
          <dl className="space-y-2 rounded-lg bg-muted p-3 text-sm">
            <Line label={t("expected")}>{money(shift.expectedCash)}</Line>
            <Line label={t("countedCash")}>{money(counted ?? 0)}</Line>
            <Line label={t("gap")}>
              <Gap value={gap ?? 0} />
            </Line>
            {!!gap && <Line label={t("reason")}>{reason}</Line>}
          </dl>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>{common("back")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={busy}
              onClick={(event) => {
                // Stays open until the API answers.
                event.preventDefault();
                void close();
              }}
            >
              {busy && <Loader2 className="animate-spin" aria-hidden />} {t("closeForGood")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function Line({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="text-end font-bold break-words">{children}</dd>
    </div>
  );
}

/** The amounts of a till; once closed, also what was counted. */
function Figures({ shift }: { shift: ShiftDetail }) {
  const t = useTranslations("finance.shift");
  const money = useMoney();
  const { closedAt, actualEndingCash, discrepancy, gapReason } = shift;
  return (
    <>
      <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
        <Figure label={t("openedAt")}>
          <DayTime at={shift.openedAt} />
        </Figure>
        {closedAt && (
          <Figure label={t("closedAt")}>
            <DayTime at={closedAt} />
          </Figure>
        )}
        <Figure label={t("startingCash")}>{money(shift.startingCash)}</Figure>
        <Figure label={t("cashIn")} tone="text-green-700">
          {money(shift.cashIn)}
        </Figure>
        <Figure label={t("cashOut")} tone="text-gray-900">
          {money(shift.cashOut)}
        </Figure>
        <Figure label={t("expected")}>{money(shift.expectedCash)}</Figure>
        {actualEndingCash !== null && <Figure label={t("countedCash")}>{money(actualEndingCash)}</Figure>}
        {discrepancy !== null && (
          <Figure label={t("gap")}>
            <Gap value={discrepancy} />
          </Figure>
        )}
      </dl>
      {gapReason && <p className="text-sm">{t("reasonGiven", { reason: isolated(gapReason) })}</p>}
    </>
  );
}

function Figure({ label, tone, children }: { label: string; tone?: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border p-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("font-bold", tone)}>{children}</dd>
    </div>
  );
}

/** The till's entries. Those cancelled stay, crossed out with their reason, and are counted apart. */
function Entries({ entries, onPrint, printLabel }: { entries: ShiftEntry[]; onPrint?: () => void; printLabel?: string }) {
  const t = useTranslations("finance.shift");
  const labels = useTranslations("labels");
  const table = useTranslations("finance.table");
  const money = useMoney();
  const cancelled = cancelledIn(entries);
  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="font-bold text-gray-800">{t("entries", { count: entries.length })}</h3>
        {onPrint && (
          <Button size="sm" variant="outline" onClick={onPrint}>
            <Printer aria-hidden /> {printLabel}
          </Button>
        )}
      </div>
      {cancelled.count > 0 && (
        <p className="mb-2 text-sm text-orange-700">{t("cancelled", { count: cancelled.count, amount: money(cancelled.amount) })}</p>
      )}
      {entries.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted-foreground">{t("noEntries")}</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {entries.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
              <span dir="ltr" className="shrink-0 font-mono text-xs text-gray-500">
                {e.reference}
              </span>
              <span className="min-w-0 flex-1">
                {labels(`transactionCategory.${e.category}`)} · {labels(`paymentMethod.${e.method}`)}
                {e.status === "voided" && e.statusNote && (
                  <span className="block text-xs text-gray-700">{table("voidReason", { note: e.statusNote })}</span>
                )}
                {e.cancelledAfter && <span className="block text-xs text-orange-700">{t("cancelledAfter")}</span>}
              </span>
              {e.status !== "confirmed" && <StatusBadge status={e.status} />}
              <SignedAmount type={e.type} status={e.status} amount={e.amount} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function History() {
  const t = useTranslations("finance.shift");
  const money = useMoney();
  const seesAll = useCan()("journal.all");
  const [page, setPage] = useState(1);
  const [printing, setPrinting] = useState<string | null>(null);
  const { data, isFetching, isError } = useShifts(page);
  if (isError && !data) return <ReadFailed>{t("historyFailed")}</ReadFailed>;
  if (!data) return <Skeleton className="h-40 w-full" />;
  if (data.total === 0) return <p className="py-8 text-center text-muted-foreground">{t("noHistory")}</p>;

  return (
    <div className={cn(isFetching && "opacity-60")}>
      {!seesAll && <p className="mb-3 rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-800">{t("ownHistory")}</p>}
      <CardTable>
        <CardTableHeader>
          <TableHead>{t("user")}</TableHead>
          <TableHead>{t("opening")}</TableHead>
          <TableHead>{t("closing")}</TableHead>
          <TableHead>{t("expectedShort")}</TableHead>
          <TableHead>{t("countedShort")}</TableHead>
          <TableHead>{t("gap")}</TableHead>
          <TableHead className="text-center">{t("print")}</TableHead>
        </CardTableHeader>
        <CardTableBody>
          {data.items.map((s) => (
            <CardRow key={s.id}>
              <CardCell layout="title">
                <p className="font-bold">{s.user?.name ?? "—"}</p>
                {s.branch && <p className="text-xs text-gray-500">{s.branch.name}</p>}
              </CardCell>
              <CardCell label={t("opening")}>
                <DayTime at={s.openedAt} />
              </CardCell>
              <CardCell label={t("closing")}>
                {s.closedAt ? (
                  <DayTime at={s.closedAt} />
                ) : (
                  <Badge variant="outline" className="border-green-200 bg-green-50 text-green-700">
                    {t("stillOpen")}
                  </Badge>
                )}
              </CardCell>
              <CardCell label={t("expectedShort")}>{s.expectedEndingCash === null ? "—" : money(s.expectedEndingCash)}</CardCell>
              <CardCell label={t("countedShort")}>{s.actualEndingCash === null ? "—" : money(s.actualEndingCash)}</CardCell>
              <CardCell label={t("gap")} className="max-w-56 whitespace-normal">
                {s.discrepancy === null ? "—" : <Gap value={s.discrepancy} />}
                {s.gapReason && <p className="text-xs text-gray-600">{s.gapReason}</p>}
              </CardCell>
              <CardCell layout="actions">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setPrinting(s.id)}
                  aria-label={t("printLabel", { name: s.user?.name ?? "—", date: isolated(formatDateTime(s.openedAt)) })}
                  title={t("print")}
                >
                  <Printer aria-hidden />
                </Button>
              </CardCell>
            </CardRow>
          ))}
        </CardTableBody>
      </CardTable>
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPageChange={setPage} />
      {printing && <SavedShiftPrint key={printing} id={printing} onDone={() => setPrinting(null)} />}
    </div>
  );
}
