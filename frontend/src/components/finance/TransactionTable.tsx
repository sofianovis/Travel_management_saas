"use client";

import Link from "next/link";
import { CardCell, CardRow, CardSort, CardTable, CardTableBody, CardTableHeader, CardTableStatus } from "@/components/data/CardTable";
import { Ban, Edit2, Landmark, Printer } from "lucide-react";
import { SortHead } from "@/components/data/SortHead";
import { Button } from "@/components/ui/button";
import { TableHead } from "@/components/ui/table";
import type { FinanceListParams } from "@/lib/api/queries";
import type { LedgerEntry, TransactionSort } from "@/lib/api/types";
import { PAYMENT_METHOD_LABELS, TRANSACTION_CATEGORY_LABELS, TRANSACTION_TYPE_LABELS } from "@/lib/labels";
import { cn } from "cn";
import { bookingHref, isEditable, partyOf, SignedAmount, StatusBadge } from "./finance-utils";

const COLUMNS = 7;
const SORTS: ReadonlyArray<{ value: TransactionSort; label: string }> = [
  { value: "date", label: "التاريخ" },
  { value: "amount", label: "المبلغ" },
];

export interface TransactionActions {
  onSettle: (entry: LedgerEntry) => void;
  onEdit: (entry: LedgerEntry) => void;
  onPrint: (entry: LedgerEntry) => void;
  /** Left out for users who may not void (the API allows agency admins only). */
  onVoid?: (entry: LedgerEntry) => void;
}

/** One page of the ledger. */
export function TransactionTable({
  entries,
  loading,
  sort,
  onSort,
  ...actions
}: {
  entries: LedgerEntry[];
  loading: boolean;
  sort: Pick<FinanceListParams, "sort" | "direction">;
  onSort: (sort: TransactionSort) => void;
} & TransactionActions) {
  return (
    <CardTable className="min-h-[300px]" toolbar={<CardSort columns={SORTS} sort={sort} onSort={onSort} />}>
      <CardTableHeader>
        <SortHead column="date" label="السند والتاريخ" sort={sort} onSort={onSort} className="ps-6" />
        <TableHead>النوع والتصنيف</TableHead>
        <SortHead column="amount" label="المبلغ" sort={sort} onSort={onSort} />
        <TableHead>طريقة الدفع والحالة</TableHead>
        <TableHead>التفاصيل</TableHead>
        <TableHead>سجلها</TableHead>
        <TableHead className="text-center">الإجراءات</TableHead>
      </CardTableHeader>
      <CardTableBody>
        {entries.length === 0 ? (
          <CardTableStatus loading={loading} columns={COLUMNS} rows={5} empty="لا توجد حركات مالية مطابقة." />
        ) : (
          entries.map((entry) => <EntryRow key={entry.id} entry={entry} loading={loading} {...actions} />)
        )}
      </CardTableBody>
    </CardTable>
  );
}

function EntryRow({ entry: t, loading, onSettle, onEdit, onPrint, onVoid }: { entry: LedgerEntry; loading: boolean } & TransactionActions) {
  const href = bookingHref(t);
  const party = partyOf(t);
  const final = t.status === "voided" || t.status === "bounced";

  return (
    <CardRow className={cn(loading && "opacity-60", final && "bg-muted/40")}>
      <CardCell layout="title" className="ps-6">
        <p dir="ltr" className="text-page-start font-mono text-sm font-bold text-gray-900">
          {t.reference}
        </p>
        <p dir="ltr" className="text-page-start text-xs text-gray-500">
          {t.date}
        </p>
      </CardCell>
      <CardCell label="النوع والتصنيف">
        <p className={cn("text-xs font-bold", t.type === "income" ? "text-green-700" : "text-red-700")}>{TRANSACTION_TYPE_LABELS[t.type]}</p>
        <p className="text-sm text-gray-700">{TRANSACTION_CATEGORY_LABELS[t.category]}</p>
      </CardCell>
      <CardCell label="المبلغ">
        <SignedAmount type={t.type} status={t.status} amount={t.amount} />
      </CardCell>
      <CardCell label="طريقة الدفع والحالة">
        <p className="mb-1 text-sm text-gray-700">{PAYMENT_METHOD_LABELS[t.method]}</p>
        <StatusBadge status={t.status} />
      </CardCell>
      <CardCell label="التفاصيل" className="max-w-64 whitespace-normal">
        {party && <p className="text-sm font-bold text-gray-800">{party}</p>}
        {t.ref &&
          (href ? (
            <Link href={href} dir="ltr" className="font-mono text-xs font-bold text-primary hover:underline">
              {t.ref}
            </Link>
          ) : (
            <span dir="ltr" className="font-mono text-xs text-gray-600">
              {t.ref}
            </span>
          ))}
        {t.notes && <p className="line-clamp-2 text-xs text-gray-500">{t.notes}</p>}
        {t.statusNote && (
          <p className="mt-1 text-xs font-medium text-gray-700">
            {t.status === "voided" ? "سبب الإلغاء" : "ملاحظة البنك"}: {t.statusNote}
            {t.statusChangedBy && ` (${t.statusChangedBy.name})`}
          </p>
        )}
      </CardCell>
      <CardCell label="سجلها" className="text-sm text-gray-700">
        {t.createdBy?.name ?? <span title="سُجلت قبل حفظ اسم المسؤول">—</span>}
      </CardCell>
      <CardCell layout="actions">
        <div className="flex items-center justify-center gap-1">
          {t.status === "pending" && (
            <Button size="sm" variant="outline" onClick={() => onSettle(t)} aria-label={`نتيجة تحصيل ${t.reference}`}>
              <Landmark aria-hidden /> التحصيل
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => onPrint(t)}
            disabled={final}
            aria-label={`طباعة السند ${t.reference}`}
            title="طباعة السند"
          >
            <Printer aria-hidden />
          </Button>
          {isEditable(t) && (
            <>
              <Button variant="ghost" size="icon-sm" onClick={() => onEdit(t)} aria-label={`تصحيح بيانات ${t.reference}`} title="تصحيح البيانات">
                <Edit2 aria-hidden />
              </Button>
              {onVoid && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => onVoid(t)}
                  aria-label={`إلغاء الحركة ${t.reference}`}
                  title="إلغاء الحركة"
                  className="hover:bg-red-50 hover:text-red-600"
                >
                  <Ban aria-hidden />
                </Button>
              )}
            </>
          )}
        </div>
      </CardCell>
    </CardRow>
  );
}
