import { useTranslations } from "use-intl";
import { Badge } from "@/components/ui/badge";
import { MONEY_KEYS, queryKeys, type FinanceListParams } from "@/lib/api/queries";
import type { Debt, LedgerEntry, TransactionStatus, TransactionType } from "@/lib/api/types";
import { exportPagedCsv, type CsvColumn } from "@/lib/csv";
import { currentLanguage, tr } from "@/lib/i18n/browser";
import { useMoney } from "@/lib/i18n/use-money";
import { notesIn } from "@/lib/notes";
import { cn } from "cn";

/** What money changing on this page touches: the ledger, shifts, the bookings it pays, and customers' payment history. */
/** Ready-made periods of the reports, from today's date in Algeria. */
export function reportPeriods(today: string) {
  const month = `${today.slice(0, 7)}-01`;
  const lastMonthEnd = new Date(Date.parse(month) - 86_400_000).toISOString().slice(0, 10);
  return [
    { key: "thisMonth", from: month, to: today },
    { key: "lastMonth", from: `${lastMonthEnd.slice(0, 7)}-01`, to: lastMonthEnd },
    { key: "thisYear", from: `${today.slice(0, 4)}-01-01`, to: today },
  ] as const;
}

export const FINANCE_KEYS = [...MONEY_KEYS, queryKeys.bookings, queryKeys.umrah, [...queryKeys.customers, "detail"]];

const STATUS_STYLE: Record<TransactionStatus, string> = {
  confirmed: "border-green-200 bg-green-50 text-green-700",
  pending: "border-orange-200 bg-orange-50 text-orange-700",
  bounced: "border-red-200 bg-red-50 text-red-700",
  voided: "border-gray-200 bg-gray-100 text-gray-600",
};

export function StatusBadge({ status }: { status: TransactionStatus }) {
  const labels = useTranslations("labels");
  return (
    <Badge variant="outline" className={cn("font-bold", STATUS_STYLE[status])}>
      {labels(`transactionStatus.${status}`)}
    </Badge>
  );
}

/** "+9.500 دج" or "−9.500 دج"; crossed out when the entry bounced or was voided. */
export function SignedAmount({ type, status, amount }: { type: TransactionType; status: TransactionStatus; amount: number }) {
  const money = useMoney();
  const dead = status === "voided" || status === "bounced";
  return (
    <span
      className={cn(
        "font-bold whitespace-nowrap",
        dead ? "text-gray-500 line-through" : status === "pending" ? "text-orange-700" : type === "income" ? "text-green-700" : "text-red-700",
      )}
    >
      {type === "income" ? "+" : "−"}
      {money(amount)}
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

/** Built at each export, in the language of the page. */
const csvColumns = (): CsvColumn<LedgerEntry>[] => [
  [tr("finance.csv.reference"), (t) => t.reference],
  [tr("finance.csv.date"), (t) => t.date],
  [tr("finance.csv.type"), (t) => tr(`labels.transactionType.${t.type}`)],
  [tr("finance.csv.category"), (t) => tr(`labels.transactionCategory.${t.category}`)],
  [tr("finance.csv.amount"), (t) => t.amount],
  [tr("payments.method"), (t) => tr(`labels.paymentMethod.${t.method}`)],
  [tr("finance.csv.status"), (t) => tr(`labels.transactionStatus.${t.status}`)],
  [tr("finance.csv.countedOn"), (t) => t.countedOn],
  [tr("finance.csv.party"), partyOf],
  [tr("finance.csv.ref"), (t) => t.ref],
  [tr("finance.csv.notes"), (t) => notesIn(currentLanguage(), t)],
  [tr("finance.csv.statusNote"), (t) => t.statusNote],
  [tr("finance.csv.by"), (t) => t.createdBy?.name ?? null],
];

/** Downloads the entries matching the filters on screen as CSV. */
export function exportFinanceCsv({ search, type, status, method, from, to, sort, direction }: FinanceListParams) {
  return exportPagedCsv("/finance", { search, type, status, method, from, to, sort, direction }, csvColumns(), "finance");
}
