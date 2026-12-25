"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "use-intl";
import { Download, HandCoins, Landmark, PieChart, Plus, TrendingUp, Vault } from "lucide-react";
import { toast } from "sonner";
import { Pagination } from "@/components/data/Pagination";
import { useCan } from "@/components/shell/SessionContext";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/api/client";
import { useFinancePage, type FinanceListParams } from "@/lib/api/queries";
import type { LedgerEntry, TransactionSort } from "@/lib/api/types";
import { PAYMENT_METHODS, TRANSACTION_SORTS, TRANSACTION_STATUSES, TRANSACTION_TYPES } from "@/lib/api/values";
import { tr } from "@/lib/i18n/browser";
import { DATE_ONLY_PATTERN } from "@/lib/forms/rules";
import { oneOf, pageFrom, useLastPageFallback, useSearchText } from "@/lib/list-params";
import { DebtsDialog, debtFilter } from "./DebtsDialog";
import { EditEntryDialog, SettleEntryDialog, VoidEntryDialog } from "./EntryDialogs";
import { exportFinanceCsv } from "./finance-utils";
import { FinanceFilters } from "./FinanceFilters";
import { FinanceStats } from "./FinanceStats";
import { ReportDialog } from "./ReportDialog";
import { ShiftDialog } from "./ShiftDialog";
import { TransactionFormDialog } from "./TransactionFormDialog";
import { TransactionTable } from "./TransactionTable";
import { VoucherPrint } from "./VoucherPrint";

const NO_FILTERS = { search: "", type: "", status: "", method: "", from: "", to: "" } as const;
const dayFrom = (value: string | null) => (value && DATE_ONLY_PATTERN.test(value) ? value : "");

/** Reads the table filters from the URL, so a reload or a shared link shows the same view. */
function useListParams(): [FinanceListParams, (next: Partial<FinanceListParams>) => void] {
  const url = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const params: FinanceListParams = {
    page: pageFrom(url.get("page")),
    search: url.get("q") ?? "",
    type: oneOf(url.get("type"), TRANSACTION_TYPES, ""),
    status: oneOf(url.get("status"), TRANSACTION_STATUSES, ""),
    method: oneOf(url.get("method"), PAYMENT_METHODS, ""),
    from: dayFrom(url.get("from")),
    to: dayFrom(url.get("to")),
    sort: oneOf(url.get("sort"), TRANSACTION_SORTS, "date"),
    direction: oneOf(url.get("dir"), ["asc", "desc"], "desc"),
  };

  const update = (next: Partial<FinanceListParams>) => {
    const p = { ...params, ...next };
    const qs = new URLSearchParams();
    // Defaults are left out, to keep the address short.
    if (p.search) qs.set("q", p.search);
    for (const key of ["type", "status", "method", "from", "to"] as const) if (p[key]) qs.set(key, p[key]);
    if (p.sort !== "date") qs.set("sort", p.sort);
    if (p.direction !== "desc") qs.set("dir", p.direction);
    if (p.page > 1) qs.set("page", String(p.page));
    const query = qs.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  return [params, update];
}

/** One dialog at a time; the ones about an entry carry it. */
type OpenDialog = { kind: "create" | "debts" | "shift" | "report" } | { kind: "edit" | "void" | "settle"; entry: LedgerEntry };

/** The finance page: totals, filters, the paged ledger and its dialogs. */
export function FinanceView() {
  const t = useTranslations("finance");
  const can = useCan();
  const search = useSearchParams();
  const open = search.get("open");
  const [params, setParams] = useListParams();
  const { data, isFetching, isPending } = useFinancePage(params);
  const [searchText, setSearchText] = useSearchText(params.search, (search) => setParams({ search, page: 1 }));
  useLastPageFallback(data, params.page, (page) => setParams({ page }));

  // The dashboard links here with a dialog already open (?open=debts&due=late, ?open=create).
  const [dialog, setDialog] = useState<OpenDialog | null>(open === "debts" || open === "create" ? { kind: open } : null);
  const [printing, setPrinting] = useState<LedgerEntry | null>(null);
  const [exporting, setExporting] = useState(false);
  const close = () => setDialog(null);
  const entryFor = (kind: "edit" | "void" | "settle") => (dialog?.kind === kind ? dialog.entry : null);

  const sortBy = (sort: TransactionSort) => {
    const same = params.sort === sort;
    setParams({ sort, direction: same && params.direction === "desc" ? "asc" : "desc", page: 1 });
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      const rows = await exportFinanceCsv(params);
      toast.success(tr("finance.exported", { count: rows }));
    } catch (error) {
      toast.error(errorMessage(error, tr("finance.exportFailed")));
    }
    setExporting(false);
  };

  return (
    <div>
      <div className="mb-6 flex flex-col items-start justify-between gap-4 xl:flex-row xl:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-800">
            <Landmark className="text-primary" aria-hidden /> {t("title")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
          {!can("journal.all") && <p className="mt-2 rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-800">{t("ownOnly")}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setDialog({ kind: "debts" })}>
            <HandCoins aria-hidden /> {t("buttons.debts")}
          </Button>
          <Button variant="outline" onClick={() => setDialog({ kind: "shift" })}>
            <Vault aria-hidden /> {t("buttons.shift")}
          </Button>
          {can("profit.view") && (
            <>
              <Button variant="outline" asChild>
                <Link href="/finance/profits">
                  <TrendingUp aria-hidden /> {t("buttons.profits")}
                </Link>
              </Button>
              <Button variant="outline" onClick={() => setDialog({ kind: "report" })}>
                <PieChart aria-hidden /> {t("buttons.report")}
              </Button>
            </>
          )}
          {can("list.export") && (
            <Button variant="outline" onClick={() => void exportCsv()} disabled={exporting}>
              <Download aria-hidden /> {t("buttons.export")}
            </Button>
          )}
          <Button onClick={() => setDialog({ kind: "create" })}>
            <Plus aria-hidden /> {t("buttons.create")}
          </Button>
        </div>
      </div>

      <FinanceStats />

      <section className="overflow-hidden rounded-2xl border border-gray-100 bg-card shadow-sm" aria-label={t("ledger")}>
        <FinanceFilters
          params={params}
          searchText={searchText}
          onSearchText={setSearchText}
          onChange={(next) => setParams({ ...next, page: 1 })}
          onClear={() => setParams({ ...NO_FILTERS, page: 1 })}
        />
        <TransactionTable
          entries={data?.items ?? []}
          loading={isPending || isFetching}
          sort={params}
          onSort={sortBy}
          onSettle={(entry) => setDialog({ kind: "settle", entry })}
          onEdit={(entry) => setDialog({ kind: "edit", entry })}
          onPrint={setPrinting}
          onVoid={can("entry.void") ? (entry) => setDialog({ kind: "void", entry }) : undefined}
        />
        {data && <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPageChange={(page) => setParams({ page })} />}
      </section>

      <TransactionFormDialog open={dialog?.kind === "create"} onClose={close} />
      <DebtsDialog open={dialog?.kind === "debts"} startWith={debtFilter(search.get("due"))} onClose={close} />
      <ShiftDialog open={dialog?.kind === "shift"} onClose={close} />
      <ReportDialog open={dialog?.kind === "report"} onClose={close} />
      <EditEntryDialog entry={entryFor("edit")} onClose={close} />
      <VoidEntryDialog entry={entryFor("void")} onClose={close} />
      <SettleEntryDialog entry={entryFor("settle")} onClose={close} />
      {printing && <VoucherPrint key={printing.id} entry={printing} onDone={() => setPrinting(null)} />}
    </div>
  );
}
