import { Building2, Car, FileText, Plane, type LucideIcon } from "lucide-react";
import { useTranslations } from "use-intl";
import { useDueMessage } from "@/components/payments/use-due-message";
import { Badge } from "@/components/ui/badge";
import { MONEY_KEYS, queryKeys, type BookingListParams } from "@/lib/api/queries";
import type { Booking, BookingPaymentStatus, BookingStatus, BookingType } from "@/lib/api/types";
import { exportPagedCsv, type CsvColumn } from "@/lib/csv";
import { businessToday, dayFirst, daysUntil, subtractMoney, whatsappUrl } from "@/lib/format";
import { tr } from "@/lib/i18n/browser";
import { useMoney } from "@/lib/i18n/use-money";
import { cn } from "cn";

/** What a change to a booking touches: bookings, the ledger and shifts, and customers' payment history. */
export const BOOKING_KEYS = [queryKeys.bookings, ...MONEY_KEYS, [...queryKeys.customers, "detail"]];

/** The payment filter's own choice: money promised to customers of cancelled bookings. */
export const TO_GIVE_BACK = "to_give_back";

/** Kept by the agency as a fee: what is still paid on a cancelled booking, less what goes back. */
export const feeOf = (booking: Pick<Booking, "status" | "paidAmount" | "refundDue">) =>
  booking.status === "cancelled" ? subtractMoney(booking.paidAmount, booking.refundDue) : 0;

/** What the customer still owes. A cancelled booking owes nothing: what was kept is a fee. */
export const remainingOf = (booking: Pick<Booking, "status" | "amount" | "paidAmount">) =>
  booking.status === "cancelled" ? 0 : subtractMoney(booking.amount, booking.paidAmount);

/** Leaves today or within two days, and is still unconfirmed or not fully paid. */
export function isUrgent(booking: Booking): boolean {
  if (!booking.date || booking.status === "cancelled") return false;
  const days = daysUntil(booking.date);
  return days >= 0 && days <= 2 && (booking.status === "pending" || booking.paymentStatus !== "paid");
}

const TYPE_ICONS: Record<BookingType, LucideIcon> = { flight: Plane, hotel: Building2, visa: FileText, transport: Car };

export function BookingTypeIcon({ type, className }: { type: BookingType; className?: string }) {
  const name = useTranslations("labels")(`bookingType.${type}`);
  const Icon = TYPE_ICONS[type];
  return (
    <span title={name} className={cn("text-gray-500", className)}>
      <Icon aria-hidden className="size-4" />
      <span className="sr-only">{name}</span>
    </span>
  );
}

export const STATUS_STYLE: Record<BookingStatus, string> = {
  confirmed: "border-green-200 bg-green-50 text-green-700",
  pending: "border-orange-200 bg-orange-50 text-orange-700",
  cancelled: "border-gray-200 bg-gray-100 text-gray-600",
};

const PAYMENT_STYLE: Record<BookingPaymentStatus, string> = {
  unpaid: "border-gray-300 bg-gray-50 text-gray-700",
  partial: "border-yellow-200 bg-yellow-50 text-yellow-800",
  paid: "border-green-200 bg-green-50 text-green-700",
};

export function PaymentBadge({ status }: { status: BookingPaymentStatus }) {
  const t = useTranslations("labels");
  return (
    <Badge variant="outline" className={cn("font-bold", PAYMENT_STYLE[status])}>
      {t(`bookingPaymentStatus.${status}`)}
    </Badge>
  );
}

/**
 * Writes the WhatsApp reminder with a booking's details and what is left to
 * pay, in the language of the page; null without a phone number.
 */
export function useReminderUrl(): (booking: Booking) => string | null {
  const t = useTranslations("bookings.reminder");
  const labels = useTranslations("labels");
  const dueLines = useDueMessage();
  const money = useMoney();
  return (booking) => {
    const due = remainingOf(booking);
    const lines = [
      t("hello", { name: booking.customerName }),
      t("intro"),
      t("reference", { value: booking.reference }),
      t("service", { value: [labels(`bookingType.${booking.type}`), booking.provider].filter(Boolean).join(" - ") }),
      booking.destination && t("destination", { value: booking.destination }),
      booking.date && t("date", { value: dayFirst(booking.date) }),
      booking.pnr && t("pnr", { value: booking.pnr }),
      due > 0 ? t("due", { amount: money(due) }) : null,
      ...dueLines(booking),
      "",
      t("bye"),
    ];
    return whatsappUrl(booking.phone, lines.filter((line) => line !== null).join("\n"));
  };
}

/** Built at each export, in the language of the page. */
const csvColumns = (): CsvColumn<Booking>[] => [
  [tr("bookings.table.reference"), (b) => b.reference],
  [tr("bookings.table.sortCreated"), (b) => businessToday(new Date(b.createdAt))],
  [tr("bookings.table.customer"), (b) => b.customerName],
  [tr("bookings.csv.phone"), (b) => b.phone],
  [tr("bookings.table.service"), (b) => tr(`labels.bookingType.${b.type}`)],
  [tr("bookings.csv.provider"), (b) => b.provider],
  [tr("bookings.csv.destination"), (b) => b.destination],
  [tr("bookings.table.travelDate"), (b) => b.date],
  [tr("bookings.csv.returnDate"), (b) => b.returnDate],
  ["PNR", (b) => b.pnr],
  [tr("bookings.csv.price"), (b) => b.amount],
  [tr("bookings.csv.paid"), (b) => b.paidAmount],
  [tr("bookings.csv.due"), (b) => remainingOf(b)],
  [tr("bookings.csv.toGiveBack"), (b) => b.refundDue],
  [tr("bookings.csv.payBefore"), (b) => b.late?.since ?? b.next?.dueOn ?? null],
  [tr("bookings.csv.payment"), (b) => tr(`labels.bookingPaymentStatus.${b.paymentStatus}`)],
  [tr("bookings.table.status"), (b) => tr(`labels.bookingStatus.${b.status}`)],
  [tr("bookings.table.agent"), (b) => b.createdBy?.name ?? null],
];

/** Downloads the bookings matching the filters on screen as CSV. */
export function exportBookingsCsv({ search, type, status, paymentStatus, toGiveBack, period, dateField, sort, direction }: BookingListParams) {
  return exportPagedCsv(
    "/bookings",
    { search, type, status, paymentStatus, toGiveBack, period, dateField, sort, direction },
    csvColumns(),
    "bookings",
  );
}
