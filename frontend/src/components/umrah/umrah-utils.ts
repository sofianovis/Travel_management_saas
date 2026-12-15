import { MONEY_KEYS, queryKeys } from "@/lib/api/queries";
import type { PackageStatus, Pilgrim, RoomType, UmrahBooking, UmrahPackage, UmrahPackageDetail, VisaStatus } from "@/lib/api/types";
import { downloadCsv, type CsvColumn } from "@/lib/csv";
import { formatMoney, whatsappUrl } from "@/lib/format";
import { ROOM_TYPE_LABELS, VISA_STATUS_LABELS } from "@/lib/labels";

/** What a change to a booking touches: packages, the ledger and shifts, and customers' trips and payments. */
export const UMRAH_KEYS = [queryKeys.umrah, ...MONEY_KEYS, [...queryKeys.customers, "detail"]];

/** Beds per room type (the API enforces them). */
export const ROOM_CAPACITY: Record<RoomType, number> = { quad: 4, triple: 3, double: 2 };

export const PACKAGE_STATUS_STYLE: Record<PackageStatus, string> = {
  draft: "border-gray-200 bg-gray-50 text-gray-700",
  open: "border-green-200 bg-green-50 text-green-700",
  closed: "border-orange-200 bg-orange-50 text-orange-700",
  completed: "border-blue-200 bg-blue-50 text-blue-700",
};

export const VISA_STATUS_STYLE: Record<VisaStatus, string> = {
  pending: "border-gray-200 bg-gray-50 text-gray-700",
  passport_received: "border-yellow-200 bg-yellow-50 text-yellow-800",
  at_embassy: "border-blue-200 bg-blue-50 text-blue-700",
  ready: "border-green-200 bg-green-50 text-green-700",
  delivered: "border-green-200 bg-green-100 text-green-800",
  rejected: "border-red-200 bg-red-50 text-red-700",
};

export const freeSeats = (pkg: Pick<UmrahPackage, "capacity" | "booked">) => Math.max(pkg.capacity - pkg.booked, 0);

/** Money of the whole package. Costs count for registered pilgrims only, not for empty seats. */
export function packageFinance(pkg: UmrahPackageDetail) {
  const sum = (read: (booking: UmrahBooking) => number) => pkg.bookings.reduce((total, b) => total + read(b), 0);
  const revenue = sum((b) => b.total);
  const cost = pkg.booked * ((pkg.costFlight ?? 0) + (pkg.costHotel ?? 0) + (pkg.costVisa ?? 0));
  return { revenue, collected: sum((b) => b.paidAmount), outstanding: sum((b) => b.remaining), cost, profit: revenue - cost };
}

/** Pilgrims sharing each numbered room, rooms in order ("2" before "10"). */
export function roomsOf(pilgrims: Pilgrim[]) {
  const rooms = new Map<string, Pilgrim[]>();
  for (const p of pilgrims) if (p.roomNumber) rooms.set(p.roomNumber, [...(rooms.get(p.roomNumber) ?? []), p]);
  return [...rooms].sort(([a], [b]) => a.localeCompare(b, "en", { numeric: true }));
}

/** WhatsApp message to the payer with the booking's balance; null without a phone number. */
export function bookingMessageUrl(booking: UmrahBooking, pkg: UmrahPackage): string | null {
  const lines = [
    `مرحباً بك ${booking.customer.name}،`,
    `حجزكم في رحلة: ${pkg.name}`,
    `رقم الحجز: ${booking.reference}`,
    pkg.departure && `تاريخ الانطلاق: ${pkg.departure}`,
    `عدد المعتمرين: ${booking.places}`,
    `المدفوع: ${formatMoney(booking.paidAmount)}`,
    booking.remaining > 0 && `المتبقي: ${formatMoney(booking.remaining)}`,
    "",
    "نتمنى لكم عمرة مقبولة!",
  ];
  return whatsappUrl(booking.customer.phone, lines.filter((line) => typeof line === "string").join("\n"));
}

/** The numbers to message the whole group: each pilgrim's own, or the payer's for those without one. */
export function groupPhones(pkg: UmrahPackageDetail): string[] {
  const payerPhone = new Map(pkg.bookings.map((b) => [b.id, b.customer.phone]));
  const phones = pkg.pilgrims.map((p) => p.whatsapp || p.phone || payerPhone.get(p.bookingId));
  return [...new Set(phones.filter((phone): phone is string => !!phone))];
}

/** Downloads the manifest as CSV, in the order on screen. */
export function exportManifestCsv(pkg: UmrahPackageDetail) {
  const references = new Map(pkg.bookings.map((b) => [b.id, b.reference]));
  const columns: CsvColumn<Pilgrim>[] = [
    ["رقم الحجز", (p) => references.get(p.bookingId) ?? null],
    ["الاسم الكامل", (p) => p.name],
    ["الاسم باللاتينية", (p) => p.nameLatin],
    ["تاريخ الميلاد", (p) => p.dateOfBirth],
    ["الجنسية", (p) => p.nationality],
    ["رقم الجواز", (p) => p.passport],
    ["انتهاء الجواز", (p) => p.passportExpiry],
    ["الهاتف", (p) => p.phone],
    ["نوع الغرفة", (p) => ROOM_TYPE_LABELS[p.roomType]],
    ["رقم الغرفة", (p) => p.roomNumber],
    ["الحافلة", (p) => p.busNumber],
    ["حالة التأشيرة", (p) => VISA_STATUS_LABELS[p.visaStatus]],
    ["رقم التأشيرة", (p) => p.visaNumber],
  ];
  // Characters Windows refuses in file names are replaced.
  downloadCsv(pkg.pilgrims, columns, `manifest_${pkg.name.replace(/[\s\\/:*?"<>|]+/g, "_")}`);
}
