"use client";

import Link from "next/link";
import { useTranslations } from "use-intl";
import { CardCell, CardRow, CardSort, CardTable, CardTableBody, CardTableHeader, CardTableStatus } from "@/components/data/CardTable";
import { Day } from "@/components/data/Day";
import { CustomerLink } from "@/components/customers/CustomerLink";
import { Ban, Edit2, Landmark, Printer } from "lucide-react";
import { SortHead } from "@/components/data/SortHead";
import { Button } from "@/components/ui/button";
import { TableHead } from "@/components/ui/table";
import type { FinanceListParams } from "@/lib/api/queries";
import type { LedgerEntry, TransactionSort } from "@/lib/api/types";
import { useNotes } from "@/lib/notes";
import { cn } from "cn";
import { bookingHref, isEditable, partyOf, SignedAmount, StatusBadge, twoBranches } from "./finance-utils";

const COLUMNS = 7;

export interface TransactionActions {
  onSettle: (entry: LedgerEntry) => void;
  onEdit: (entry: LedgerEntry) => void;
  onPrint: (entry: LedgerEntry) => void;
  onVoid: (entry: LedgerEntry) => void;
}

/** One page of the ledger. */
export function TransactionTable({
  entries,
  loading,
  failed,
  sort,
  onSort,
  ...actions
}: {
  entries: LedgerEntry[];
  loading: boolean;
  failed: boolean;
  sort: Pick<FinanceListParams, "sort" | "direction">;
  onSort: (sort: TransactionSort) => void;
} & TransactionActions) {
  const t = useTranslations("finance.table");
  const sorts: ReadonlyArray<{ value: TransactionSort; label: string }> = [
    { value: "date", label: t("date") },
    { value: "amount", label: t("amount") },
  ];
  return (
    <CardTable className="min-h-[300px]" toolbar={<CardSort columns={sorts} sort={sort} onSort={onSort} />}>
      <CardTableHeader>
        <SortHead column="date" label={t("voucher")} sort={sort} onSort={onSort} className="ps-6" />
        <TableHead>{t("kind")}</TableHead>
        <SortHead column="amount" label={t("amount")} sort={sort} onSort={onSort} />
        <TableHead>{t("method")}</TableHead>
        <TableHead>{t("details")}</TableHead>
        <TableHead>{t("by")}</TableHead>
        <TableHead className="text-center">{t("actions")}</TableHead>
      </CardTableHeader>
      <CardTableBody>
        {entries.length === 0 ? (
          <CardTableStatus loading={loading} failed={failed} columns={COLUMNS} rows={5} empty={t("empty")} />
        ) : (
          entries.map((entry) => <EntryRow key={entry.id} entry={entry} loading={loading} {...actions} />)
        )}
      </CardTableBody>
    </CardTable>
  );
}

function EntryRow({ entry: e, loading, onSettle, onEdit, onPrint, onVoid }: { entry: LedgerEntry; loading: boolean } & TransactionActions) {
  const t = useTranslations("finance.table");
  const labels = useTranslations("labels");
  const notes = useNotes()(e);
  const href = bookingHref(e);
  const party = partyOf(e);
  const branches = twoBranches(e);
  const final = e.status === "voided" || e.status === "bounced";

  return (
    <CardRow className={cn(loading && "opacity-60", final && "bg-muted")}>
      <CardCell layout="title" className="ps-6">
        <p dir="ltr" className="text-page-start font-mono text-sm font-bold text-gray-900">
          {e.reference}
        </p>
        <p className="text-xs text-gray-500">
          <Day date={e.date} />
        </p>
      </CardCell>
      <CardCell label={t("kind")}>
        <p className={cn("text-xs font-bold", e.type === "income" ? "text-green-700" : "text-gray-700")}>{labels(`transactionType.${e.type}`)}</p>
        <p className="text-sm text-gray-700">{labels(`transactionCategory.${e.category}`)}</p>
      </CardCell>
      <CardCell label={t("amount")}>
        <SignedAmount type={e.type} status={e.status} amount={e.amount} />
      </CardCell>
      <CardCell label={t("method")}>
        <p className="mb-1 text-sm text-gray-700">{labels(`paymentMethod.${e.method}`)}</p>
        <StatusBadge status={e.status} />
      </CardCell>
      <CardCell label={t("details")} className="max-w-64 whitespace-normal">
        {party && <CustomerLink id={e.customer?.id} name={party} className="text-sm text-gray-800 as-cards:ms-auto" />}
        {e.ref &&
          (href ? (
            <Link href={href} dir="ltr" className="font-mono text-xs font-bold text-blue-700 hover:underline">
              {e.ref}
            </Link>
          ) : (
            <span dir="ltr" className="font-mono text-xs text-gray-600">
              {e.ref}
            </span>
          ))}
        {branches && <p className="text-xs text-blue-800">{t("branches", branches)}</p>}
        {notes && <p className="line-clamp-2 text-xs text-gray-500">{notes}</p>}
        {e.statusNote && (
          <p className="mt-1 text-xs font-medium text-gray-700">
            {t(e.status === "voided" ? "voidReason" : "bankNote", { note: e.statusNote })}
            {e.statusChangedBy && ` (${e.statusChangedBy.name})`}
          </p>
        )}
      </CardCell>
      <CardCell label={t("by")} className="text-sm text-gray-700">
        {e.createdBy?.name ?? <span title={t("noAuthor")}>—</span>}
      </CardCell>
      <CardCell layout="actions">
        <div className="flex items-center justify-center gap-1">
          {e.status === "pending" && (
            <Button size="sm" variant="outline" onClick={() => onSettle(e)} aria-label={t("settleLabel", { reference: e.reference })}>
              <Landmark aria-hidden /> {t("settle")}
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => onPrint(e)}
            disabled={final}
            aria-label={t("printLabel", { reference: e.reference })}
            title={t("print")}
          >
            <Printer aria-hidden />
          </Button>
          {isEditable(e) && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => onEdit(e)}
              aria-label={t("editLabel", { reference: e.reference })}
              title={t("edit")}
            >
              <Edit2 aria-hidden />
            </Button>
          )}
          {e.mayVoid && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => onVoid(e)}
              aria-label={t("voidLabel", { reference: e.reference })}
              title={t("void")}
              className="hover:bg-red-50 hover:text-red-600"
            >
              <Ban aria-hidden />
            </Button>
          )}
        </div>
      </CardCell>
    </CardRow>
  );
}
