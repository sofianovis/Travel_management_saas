import { Badge } from "@/components/ui/badge";
import { MONEY_KEYS, queryKeys, type FinanceListParams } from "@/lib/api/queries";
import type { Debt, LedgerEntry, TransactionStatus, TransactionType } from "@/lib/api/types";
import { exportPagedCsv, type CsvColumn } from "@/lib/csv";
import { formatMoney } from "@/lib/format";
import { PAYMENT_METHOD_LABELS, TRANSACTION_CATEGORY_LABELS, TRANSACTION_STATUS_LABELS, TRANSACTION_TYPE_LABELS } from "@/lib/labels";
import { cn } from "cn";

/** What money changing on this page touches: the ledger, shifts, the bookings it pays, and customers' payment history. */
export const FINANCE_KEYS = [...MONEY_KEYS, queryKeys.bookings, queryKeys.umrah, [...queryKeys.customers, "detail"]];

const STATUS_STYLE: Record<TransactionStatus, string> = {
  confirmed: "border-green-200 bg-green-50 text-green-700",
  pending: "border-orange-200 bg-orange-50 text-orange-700",
  bounced: "border-red-200 bg-red-50 text-red-700",
  voided: "border-gray-200 bg-gray-100 text-gray-600",
};

export function StatusBadge({ status }: { status: TransactionStatus }) {
  return (
    <Badge variant="outline" className={cn("font-bold", STATUS_STYLE[status])}>
      {TRANSACTION_STATUS_LABELS[status]}
    </Badge>
  );
}

/** "+9.500 دج" or "−9.500 دج"; crossed out when the entry bounced or was voided. */
export function SignedAmount({ type, status, amount }: { type: TransactionType; status: TransactionStatus; amount: number }) {
  const dead = status === "voided" || status === "bounced";
  return (
    <span
      className={cn(
        "font-bold whitespace-nowrap",
        dead ? "text-gray-500 line-through" : status === "pending" ? "text-orange-700" : type === "income" ? "text-green-700" : "text-red-700",
      )}
    >
      {type === "income" ? "+" : "−"}
      {formatMoney(amount)}
    </span>
  );
}

/** Entries written by a booking change only through it; voided and bounced ones are final. */
export const isEditable = (entry: LedgerEntry) => entry.source === "manual" && (entry.status === "confirmed" || entry.status === "pending");

/** Who paid or was paid: the customer file, the name typed on the booking, or the supplier. */
export const partyOf = (entry: LedgerEntry) => entry.customer?.name ?? entry.booking?.customerName ?? entry.supplierName;

/** The page of the booking an entry pays; null for manual entries and deleted bookings. */
export function bookingHref(entry: LedgerEntry): string | null {
  if (entry.bookingId && entry.ref) return `/bookings?q=${encodeURIComponent(entry.ref)}`;
  if (entry.umrahBooking) return `/hajj-umrah/${entry.umrahBooking.packageId}`;
  return null;
}

/** Where payments on an unpaid booking are sent. */
export const paymentEndpoint = (debt: Pick<Debt, "kind" | "id">) =>
  debt.kind === "umrah" ? `/umrah/bookings/${debt.id}/payments` : `/bookings/${debt.id}/payments`;

const CSV_COLUMNS: CsvColumn<LedgerEntry>[] = [
  ["رقم السند", (t) => t.reference],
  ["التاريخ", (t) => t.date],
  ["النوع", (t) => TRANSACTION_TYPE_LABELS[t.type]],
  ["التصنيف", (t) => TRANSACTION_CATEGORY_LABELS[t.category]],
  ["المبلغ (د.ج)", (t) => t.amount],
  ["طريقة الدفع", (t) => PAYMENT_METHOD_LABELS[t.method]],
  ["الحالة", (t) => TRANSACTION_STATUS_LABELS[t.status]],
  ["احتُسب بتاريخ", (t) => t.countedOn],
  ["العميل أو المورد", partyOf],
  ["المرجع", (t) => t.ref],
  ["البيان", (t) => t.notes],
  ["سبب الإلغاء أو ملاحظة البنك", (t) => t.statusNote],
  ["سجلها", (t) => t.createdBy?.name ?? null],
];

/** Downloads the entries matching the filters on screen as CSV. */
export function exportFinanceCsv({ search, type, status, method, from, to, sort, direction }: FinanceListParams) {
  return exportPagedCsv("/finance", { search, type, status, method, from, to, sort, direction }, CSV_COLUMNS, "finance");
}
