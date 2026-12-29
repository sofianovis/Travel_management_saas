"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "use-intl";
import { Download, HandCoins, PieChart, Plus, TrendingUp, Vault } from "lucide-react";
import { PageTitle } from "@/components/shell/PageTitle";
import { toast } from "sonner";
import { BranchShown } from "@/components/data/BranchShown";
import { MoreMenu } from "@/components/data/MoreMenu";
import { NothingYet } from "@/components/data/NothingYet";
import { Pagination } from "@/components/data/Pagination";
import { useListTop } from "@/components/data/use-list-top";
import { useCan } from "@/components/shell/SessionContext";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { errorMessage } from "@/lib/api/client";
import { useFinancePage, type FinanceListParams } from "@/lib/api/queries";
import type { LedgerEntry, TransactionSort } from "@/lib/api/types";
import { PAYMENT_METHODS, TRANSACTION_SORTS, TRANSACTION_STATUSES, TRANSACTION_TYPES } from "@/lib/api/values";
import { tr } from "@/lib/i18n/browser";
import { isUsableDay } from "@/lib/forms/typed";
import { isPastEnd, oneOf, pageFrom, replaceQuery, useLastPageFallback, useSearchText } from "@/lib/list-params";
import { DebtsDialog, debtFilter } from "./DebtsDialog";
import { EditEntryDialog, SettleEntryDialog, VoidEntryDialog } from "./EntryDialogs";
import { exportFinanceCsv } from "./finance-utils";
import { FinanceFilters } from "./FinanceFilters";
import { FinanceStats } from "./FinanceStats";
import { ReportDialog } from "./ReportDialog";
import { ShiftDialog } from "./ShiftDialog";
import { TransactionFormDialog } from "./TransactionFormDialog";
import { TransactionSortChoice, TransactionTable } from "./TransactionTable";
import { VoucherPrint } from "./VoucherPrint";

const NO_FILTERS = { search: "", type: "", status: "", method: "", from: "", to: "" } as const;
const dayFrom = (value: string | null) => (value && isUsableDay(value) ? value : "");

/** Reads the table filters from the URL, so a reload or a shared link shows the same view. */
function useListParams(): [FinanceListParams, (next: Partial<FinanceListParams>) => void] {
  const url = useSearchParams();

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
    replaceQuery(qs);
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
  const { data, isFetching, isPending, isError } = useFinancePage(params);
  const [section, toTop] = useListTop();
  /** Shows something else in the ledger, from its first row. */
  const show = (next: Partial<FinanceListParams>) => {
    setParams(next);
    toTop();
  };
  const [searchText, setSearchText] = useSearchText(params.search, (search) => show({ search, page: 1 }));
  useLastPageFallback(data, params.page, (page) => setParams({ page }));

  // The dashboard links here with a dialog already open (?open=debts&due=late, ?open=create).
  const [dialog, setDialog] = useState<OpenDialog | null>(open === "debts" || open === "create" ? { kind: open } : null);
  const [printing, setPrinting] = useState<LedgerEntry | null>(null);
  const [exporting, setExporting] = useState(false);
  const close = () => setDialog(null);
  const entryFor = (kind: "edit" | "void" | "settle") => (dialog?.kind === kind ? dialog.entry : null);

  const sortBy = (sort: TransactionSort) => {
    const same = params.sort === sort;
    show({ sort, direction: same && params.direction === "desc" ? "asc" : "desc", page: 1 });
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
      <div className="mb-3 flex flex-col items-start justify-between gap-3 md:mb-6 md:gap-4 xl:flex-row xl:items-center">
        <div>
          <PageTitle page="finance" />
          <p className="mt-1 text-sm text-muted-foreground max-md:hidden">{t("subtitle")}</p>
          <BranchShown />
          {!can("journal.all") && <p className="mt-2 rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-800">{t("ownOnly")}</p>}
        </div>
        {/* On phones: the two used all day, the others in a menu; "new" is behind the "+". */}
        <div className="flex flex-wrap gap-2 max-md:w-full max-md:[&>button:not([aria-haspopup])]:flex-auto max-md:[&>button:not([aria-haspopup])]:px-2 max-md:[&>button:not([aria-haspopup])>svg]:hidden">
          <Button variant="outline" onClick={() => setDialog({ kind: "debts" })}>
            <HandCoins aria-hidden /> {t("buttons.debts")}
          </Button>
          <Button variant="outline" onClick={() => setDialog({ kind: "shift" })}>
            <Vault aria-hidden /> {t("buttons.shift")}
          </Button>
          {can("profit.view") && (
            <>
              <Button variant="outline" asChild className="max-md:hidden">
                <Link href="/finance/profits">
                  <TrendingUp aria-hidden /> {t("buttons.profits")}
                </Link>
              </Button>
              <Button variant="outline" onClick={() => setDialog({ kind: "report" })} className="max-md:hidden">
                <PieChart aria-hidden /> {t("buttons.report")}
              </Button>
            </>
          )}
          {can("list.export") && (
            <Button variant="outline" onClick={() => void exportCsv()} disabled={exporting} className="max-md:hidden">
              <Download aria-hidden /> {t("buttons.export")}
            </Button>
          )}
          <Button onClick={() => setDialog({ kind: "create" })} className="max-md:hidden">
            <Plus aria-hidden /> {t("buttons.create")}
          </Button>
          {(can("profit.view") || can("list.export")) && (
            <MoreMenu label={t("buttons.more")} className="md:hidden">
              {can("profit.view") && (
                <>
                  <DropdownMenuItem asChild>
                    <Link href="/finance/profits">
                      <TrendingUp aria-hidden /> {t("buttons.profits")}
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setDialog({ kind: "report" })}>
                    <PieChart aria-hidden /> {t("buttons.report")}
                  </DropdownMenuItem>
                </>
              )}
              {can("list.export") && (
                <DropdownMenuItem onSelect={() => void exportCsv()} disabled={exporting}>
                  <Download aria-hidden /> {t("buttons.export")}
                </DropdownMenuItem>
              )}
            </MoreMenu>
          )}
        </div>
      </div>

      <FinanceStats />

      <section ref={section} className="overflow-clip rounded-2xl border border-gray-100 bg-card shadow-sm" aria-label={t("ledger")}>
        <FinanceFilters
          params={params}
          searchText={searchText}
          onSearchText={setSearchText}
          onChange={(next) => show({ ...next, page: 1 })}
          onClear={() => show({ ...NO_FILTERS, page: 1 })}
        >
          <TransactionSortChoice sort={params} onSort={sortBy} className="md:hidden" />
        </FinanceFilters>
        <TransactionTable
          entries={data?.items ?? []}
          loading={isPending || isFetching || isPastEnd(data)}
          failed={isError}
          empty={
            params.search || params.type || params.status || params.method || params.from || params.to ? (
              t("table.empty")
            ) : (
              <NothingYet text={t("table.nothingYet")}>
                <Button onClick={() => setDialog({ kind: "create" })}>
                  <Plus aria-hidden /> {t("buttons.create")}
                </Button>
              </NothingYet>
            )
          }
          sort={params}
          onSort={sortBy}
          onSettle={(entry) => setDialog({ kind: "settle", entry })}
          onEdit={(entry) => setDialog({ kind: "edit", entry })}
          onPrint={setPrinting}
          onVoid={(entry) => setDialog({ kind: "void", entry })}
        />
        {data && <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPageChange={(page) => show({ page })} />}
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
