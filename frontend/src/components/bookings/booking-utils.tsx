import { Building2, Car, FileText, Plane, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { MONEY_KEYS, queryKeys, type BookingListParams } from "@/lib/api/queries";
import type { Booking, BookingPaymentStatus, BookingStatus, BookingType } from "@/lib/api/types";
import { exportPagedCsv, type CsvColumn } from "@/lib/csv";
import { businessToday, daysUntil, subtractMoney, whatsappUrl } from "@/lib/format";
import { BOOKING_PAYMENT_STATUS_LABELS, BOOKING_STATUS_LABELS, BOOKING_TYPE_LABELS } from "@/lib/labels";
import { cn } from "cn";

/** What a change to a booking touches: bookings, the ledger and shifts, and customers' payment history. */
export const BOOKING_KEYS = [queryKeys.bookings, ...MONEY_KEYS, [...queryKeys.customers, "detail"]];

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
  const Icon = TYPE_ICONS[type];
  return (
    <span title={BOOKING_TYPE_LABELS[type]} className={cn("text-gray-500", className)}>
      <Icon aria-hidden className="size-4" />
      <span className="sr-only">{BOOKING_TYPE_LABELS[type]}</span>
    </span>
  );
}

export const STATUS_STYLE: Record<BookingStatus, string> = {
  confirmed: "border-green-200 bg-green-50 text-green-700",
  pending: "border-orange-200 bg-orange-50 text-orange-700",
  cancelled: "border-red-200 bg-red-50 text-red-700",
};

const PAYMENT_STYLE: Record<BookingPaymentStatus, string> = {
  unpaid: "border-red-200 bg-red-50 text-red-700",
  partial: "border-yellow-200 bg-yellow-50 text-yellow-800",
  paid: "border-green-200 bg-green-50 text-green-700",
};

export function PaymentBadge({ status }: { status: BookingPaymentStatus }) {
  return (
    <Badge variant="outline" className={cn("font-bold", PAYMENT_STYLE[status])}>
      {BOOKING_PAYMENT_STATUS_LABELS[status]}
    </Badge>
  );
}

/** WhatsApp reminder with the booking's details; null without a phone number. */
export function reminderUrl(booking: Booking): string | null {
  const lines = [
    `مرحباً بك ${booking.customerName}،`,
    "هذا تذكير بحجزك:",
    `رقم الحجز: ${booking.reference}`,
    `نوع الخدمة: ${[BOOKING_TYPE_LABELS[booking.type], booking.provider].filter(Boolean).join(" - ")}`,
    booking.destination && `الوجهة: ${booking.destination}`,
    booking.date && `تاريخ السفر: ${booking.date}`,
    booking.pnr && `رمز الحجز (PNR): ${booking.pnr}`,
    "",
    "نتمنى لك رحلة سعيدة!",
  ];
  return whatsappUrl(booking.phone, lines.filter((line) => line !== null).join("\n"));
}

const CSV_COLUMNS: CsvColumn<Booking>[] = [
  ["رقم الحجز", (b) => b.reference],
  ["تاريخ التسجيل", (b) => businessToday(new Date(b.createdAt))],
  ["العميل", (b) => b.customerName],
  ["الهاتف", (b) => b.phone],
  ["الخدمة", (b) => BOOKING_TYPE_LABELS[b.type]],
  ["المزود", (b) => b.provider],
  ["الوجهة", (b) => b.destination],
  ["تاريخ السفر", (b) => b.date],
  ["تاريخ العودة", (b) => b.returnDate],
  ["PNR", (b) => b.pnr],
  ["السعر", (b) => b.amount],
  ["المدفوع", (b) => b.paidAmount],
  ["المتبقي", (b) => remainingOf(b)],
  ["حالة الدفع", (b) => BOOKING_PAYMENT_STATUS_LABELS[b.paymentStatus]],
  ["الحالة", (b) => BOOKING_STATUS_LABELS[b.status]],
  ["المسؤول", (b) => b.createdBy?.name ?? null],
];

/** Downloads the bookings matching the filters on screen as CSV. */
export function exportBookingsCsv({ search, type, status, paymentStatus, period, dateField, sort, direction }: BookingListParams) {
  return exportPagedCsv("/bookings", { search, type, status, paymentStatus, period, dateField, sort, direction }, CSV_COLUMNS, "bookings");
}
