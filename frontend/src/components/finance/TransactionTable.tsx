"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useTranslations } from "use-intl";
import { CardCell, CardSort, CardTable, CardTableBody, CardTableHeader, CardTableStatus, ShortCardRow } from "@/components/data/CardTable";
import { Day } from "@/components/data/Day";
import { RowAction, RowMenu } from "@/components/data/RowAction";
import { CustomerLink } from "@/components/customers/CustomerLink";
import { ArrowDownToLine, ArrowUpToLine, Ban, Edit2, Landmark, Printer } from "lucide-react";
import { SortHead } from "@/components/data/SortHead";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { TableHead } from "@/components/ui/table";
import type { FinanceListParams } from "@/lib/api/queries";
import type { LedgerEntry, TransactionSort } from "@/lib/api/types";
import { isolated } from "@/lib/format";
import { LINE } from "@/components/payments/DueLines";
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

/** The order of the cards, in place of the column headers. */
export function TransactionSortChoice({
  sort,
  onSort,
  className,
}: {
  sort: Pick<FinanceListParams, "sort" | "direction">;
  onSort: (sort: TransactionSort) => void;
  className?: string;
}) {
  const t = useTranslations("finance.table");
  const sorts: ReadonlyArray<{ value: TransactionSort; label: string }> = [
    { value: "date", label: t("date") },
    { value: "amount", label: t("amount") },
  ];
  return <CardSort columns={sorts} sort={sort} onSort={onSort} className={className} />;
}

/** One page of the ledger. */
export function TransactionTable({
  entries,
  loading,
  failed,
  empty,
  sort,
  onSort,
  ...actions
}: {
  entries: LedgerEntry[];
  loading: boolean;
  failed: boolean;
  /** In place of the rows when there are none. */
  empty: ReactNode;
  sort: Pick<FinanceListParams, "sort" | "direction">;
  onSort: (sort: TransactionSort) => void;
} & TransactionActions) {
  const t = useTranslations("finance.table");
  return (
    <CardTable className="min-h-[300px]" toolbar={<TransactionSortChoice sort={sort} onSort={onSort} />} toolbarClassName="max-md:hidden">
      <CardTableHeader>
        <SortHead column="date" label={t("voucher")} sort={sort} onSort={onSort} className="ps-6" />
        <TableHead>{t("kind")}</TableHead>
        <SortHead column="amount" label={t("amount")} sort={sort} onSort={onSort} />
        <TableHead>{t("method")}</TableHead>
        <TableHead>{t("details")}</TableHead>
        <TableHead>{t("by")}</TableHead>
        <TableHead className="text-center">{t("actions")}</TableHead>
      </CardTableHeader>
      <CardTableBody short>
        {entries.length === 0 ? (
          <CardTableStatus loading={loading} failed={failed} columns={COLUMNS} rows={5} empty={empty} />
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
  const category = labels(`transactionCategory.${e.category}`);
  const branches = twoBranches(e);
  const final = e.status === "voided" || e.status === "bounced";

  return (
    <ShortCardRow
      className={cn(loading && "opacity-60", final && "bg-muted")}
      short={{
        icon: (
          <>
            {e.type === "income" ? (
              <ArrowDownToLine aria-hidden className="size-4 text-green-700" />
            ) : (
              <ArrowUpToLine aria-hidden className="size-4" />
            )}
            <span className="sr-only">{labels(`transactionType.${e.type}`)}</span>
          </>
        ),
        title: party ?? category,
        amount: <SignedAmount type={e.type} status={e.status} amount={e.amount} />,
        line: (
          <>
            <Day date={e.date} />
            {party && ` · ${category}`} · {labels(`paymentMethod.${e.method}`)}
          </>
        ),
        note:
          e.status === "confirmed" ? (
            <bdi dir="ltr" className="font-mono">
              {e.reference}
            </bdi>
          ) : (
            <span className={cn("font-bold", e.status === "pending" ? "text-orange-700" : e.status === "bounced" && "text-red-700")}>
              {labels(`transactionStatus.${e.status}`)}
            </span>
          ),
      }}
    >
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
        <p className="text-sm text-gray-700">{category}</p>
      </CardCell>
      <CardCell label={t("amount")}>
        <SignedAmount type={e.type} status={e.status} amount={e.amount} />
      </CardCell>
      <CardCell label={t("method")}>
        <p className="text-sm text-gray-700 as-cards:mb-1">{labels(`paymentMethod.${e.method}`)}</p>
        <StatusBadge status={e.status} />
      </CardCell>
      <CardCell label={t("details")} className="max-w-80 whitespace-normal">
        <div className={LINE}>
          {party && <CustomerLink id={e.customer?.id} name={party} className="text-sm text-gray-800 as-cards:ms-auto" />}
          {e.ref &&
            (href ? (
              <Link href={href} dir="ltr" className="font-mono text-sm font-bold text-blue-700 hover:underline">
                {e.ref}
              </Link>
            ) : (
              <span dir="ltr" className="font-mono text-sm text-gray-600">
                {e.ref}
              </span>
            ))}
        </div>
        {branches && <p className="text-xs text-blue-800">{t("branches", branches)}</p>}
        {/* One line where a mouse can show the rest. */}
        {notes && (
          <p title={notes} className="line-clamp-2 text-sm text-gray-500 as-table:pointer-fine:line-clamp-1">
            {notes}
          </p>
        )}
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
        <div className="flex items-center justify-center gap-1 as-cards:flex-wrap">
          {e.status === "pending" && (
            <Button size="sm" variant="outline" onClick={() => onSettle(e)} aria-label={t("settleLabel", { reference: e.reference })}>
              <Landmark aria-hidden /> {t("settle")}
            </Button>
          )}
          <RowAction
            icon={<Printer aria-hidden />}
            word={t("printWord")}
            label={t("printLabel", { reference: e.reference })}
            title={t("print")}
            onClick={() => onPrint(e)}
            disabled={final}
          />
          {isEditable(e) && (
            <RowAction
              icon={<Edit2 aria-hidden />}
              word={t("edit")}
              label={t("editLabel", { reference: e.reference })}
              title={t("edit")}
              onClick={() => onEdit(e)}
            />
          )}
          {e.mayVoid && (
            <RowMenu label={t("more", { reference: isolated(e.reference) })}>
              <DropdownMenuItem variant="destructive" onSelect={() => onVoid(e)}>
                <Ban aria-hidden /> {t("voidLabel", { reference: isolated(e.reference) })}
              </DropdownMenuItem>
            </RowMenu>
          )}
        </div>
      </CardCell>
    </ShortCardRow>
  );
}
