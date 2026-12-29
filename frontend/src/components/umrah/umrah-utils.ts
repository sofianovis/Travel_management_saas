import { useTranslations } from "use-intl";
import { useDueMessage } from "@/components/payments/use-due-message";
import { MONEY_KEYS, queryKeys } from "@/lib/api/queries";
import type { PackageStatus, FollowUpStep, Pilgrim, StepState, UmrahBooking, UmrahPackage, UmrahPackageDetail } from "@/lib/api/types";
import { downloadCsv, recordExport, type CsvColumn } from "@/lib/csv";
import { dayFirst, whatsappUrl } from "@/lib/format";
import { tr } from "@/lib/i18n/browser";
import { useMoney } from "@/lib/i18n/use-money";
import { isAlgerian } from "@/lib/nationality";
import type { DocumentCheck } from "@/lib/umrah/documents";
import { stayNames } from "@/lib/umrah/rooms";
import { stepOf } from "@/lib/umrah/steps";
import { isCostMissing, pilgrimCost, takesBed } from "@/lib/umrah/travellers";
import { seasonParam, type SeasonChoice } from "@/lib/umrah/use-season";

/** What a change to a booking touches: packages, the ledger and shifts, and customers' trips and payments. */
export const UMRAH_KEYS = [queryKeys.umrah, ...MONEY_KEYS, [...queryKeys.customers, "detail"]];

export type ProgrammeTab = "bookings" | "manifest" | "followUp" | "rooms" | "offer" | "print";

/** A programme's page. With `q`, only the bookings (or the pilgrims) found. */
export function packageHref(id: string, { tab, q }: { tab?: ProgrammeTab; q?: string } = {}) {
  const query = new URLSearchParams({ ...(tab && { tab }), ...(q && { q }) }).toString();
  return `/hajj-umrah/${id}${query && `?${query}`}`;
}

export const flightsHref = (season: SeasonChoice) => `/hajj-umrah/flights?season=${seasonParam(season)}`;

export const PACKAGE_STATUS_STYLE: Record<PackageStatus, string> = {
  draft: "border-gray-200 bg-gray-50 text-gray-700",
  open: "border-green-200 bg-green-50 text-green-700",
  closed: "border-orange-200 bg-orange-50 text-orange-700",
  completed: "border-blue-200 bg-blue-50 text-blue-700",
};

export const STEP_STATE_STYLE: Record<StepState, string> = {
  todo: "border-gray-200 bg-gray-50 text-gray-700",
  sent: "border-blue-200 bg-blue-50 text-blue-700",
  done: "border-green-200 bg-green-50 text-green-700",
  refused: "border-red-200 bg-red-50 text-red-700",
};

/** Money of the whole package. Costs count for registered pilgrims only, by kind and room type, not for empty seats. */
export function packageFinance(pkg: UmrahPackageDetail) {
  const sum = (read: (booking: UmrahBooking) => number) => pkg.bookings.reduce((total, b) => total + read(b), 0);
  // What still goes back to a customer was not sold.
  const revenue = sum((b) => b.total - b.refundDue);
  const cost = pkg.pilgrims.reduce((total, p) => total + pilgrimCost(pkg, p), 0);
  return {
    revenue,
    collected: sum((b) => b.paidAmount),
    outstanding: sum((b) => b.remaining),
    late: sum((b) => b.late?.amount ?? 0),
    cost,
    profit: revenue - cost,
    /** Pilgrims whose cost is not entered, or only in part. */
    withoutCost: pkg.pilgrims.filter((p) => isCostMissing(pkg, p)).length,
  };
}

/**
 * Writes the WhatsApp message to the payer with the booking's balance, in the
 * language of the page; null without a phone number.
 */
export function useBookingMessageUrl(): (booking: UmrahBooking, pkg: UmrahPackage) => string | null {
  const t = useTranslations("umrah.message");
  const dueLines = useDueMessage();
  const money = useMoney();
  return (booking, pkg) => {
    const lines = [
      t("hello", { name: booking.customer.name }),
      t("trip", { value: pkg.name }),
      t("reference", { value: booking.reference }),
      pkg.departure && t("departure", { value: dayFirst(pkg.departure) }),
      t("places", { value: String(booking.places) }),
      t("paid", { value: money(booking.paidAmount) }),
      booking.remaining > 0 && t("due", { value: money(booking.remaining) }),
      ...dueLines(booking),
      "",
      t("bye"),
    ];
    return whatsappUrl(booking.customer.phone, lines.filter((line) => typeof line === "string").join("\n"));
  };
}

/** The numbers to message the whole group: each pilgrim's own, or the payer's for those without one. */
export function groupPhones(pkg: UmrahPackageDetail): string[] {
  const payerPhone = new Map(pkg.bookings.map((b) => [b.id, b.customer.phone]));
  const phones = pkg.pilgrims.map((p) => p.whatsapp || p.phone || payerPhone.get(p.bookingId));
  return [...new Set(phones.filter((phone): phone is string => !!phone))];
}

/**
 * Downloads the manifest as CSV, in the order on screen. `files`: the
 * documents of each pilgrim (packageFiles); `followed`: the agency's steps.
 */
export async function exportManifestCsv(pkg: UmrahPackageDetail, files: ReadonlyMap<string, DocumentCheck[]>, followed: readonly FollowUpStep[]) {
  const references = new Map(pkg.bookings.map((b) => [b.id, b.reference]));
  const names = new Map(pkg.pilgrims.map((p) => [p.id, p.name]));
  const columns: CsvColumn<Pilgrim>[] = [
    [tr("umrah.bookings.reference"), (p) => references.get(p.bookingId) ?? null],
    [tr("umrah.csv.name"), (p) => p.name],
    [tr("umrah.csv.nameLatin"), (p) => p.nameLatin],
    [tr("umrah.csv.birth"), (p) => p.dateOfBirth],
    [tr("umrah.csv.nationality"), (p) => (isAlgerian(p.nationality) ? tr("labels.nationality.algerian") : p.nationality)],
    [tr("umrah.csv.passport"), (p) => p.passport],
    [tr("umrah.csv.passportExpiry"), (p) => p.passportExpiry],
    [tr("umrah.csv.phone"), (p) => p.phone],
    [tr("customers.csv.fatherName"), (p) => p.fatherName],
    [tr("customers.csv.fatherNameLatin"), (p) => p.fatherNameLatin],
    [tr("customers.csv.grandfatherName"), (p) => p.grandfatherName],
    [tr("customers.csv.grandfatherNameLatin"), (p) => p.grandfatherNameLatin],
    [tr("customers.csv.profession"), (p) => p.profession],
    [tr("customers.csv.vaccine"), (p) => p.meningitisDate],
    [tr("customers.csv.contactName"), (p) => p.contactName],
    [tr("customers.csv.contactPhone"), (p) => p.contactPhone],
    [tr("umrah.csv.mahram"), (p) => (p.mahramId ? (names.get(p.mahramId) ?? null) : null)],
    [tr("umrah.csv.mahramRelation"), (p) => (p.mahramId && p.mahramRelation ? tr(`labels.mahramRelation.${p.mahramRelation}`) : null)],
    [tr("umrah.csv.kind"), (p) => tr(`labels.pilgrimKind.${p.kind}`)],
    [tr("umrah.csv.roomType"), (p) => (takesBed(p.kind) ? tr(`labels.roomType.${p.roomType}`) : null)],
    // One column per hotel; a provisional number still tells who shares a room.
    ...[...stayNames(pkg.stays, ({ city, otherCity }) => otherCity ?? tr(`labels.stayCity.${city}`))].map(([stayId, stay]): CsvColumn<Pilgrim> => {
      const rooms = pkg.rooms.filter((room) => room.stayId === stayId);
      return [
        tr("umrah.csv.roomAt", { stay }),
        (p) => {
          const room = rooms.find(({ pilgrimIds }) => pilgrimIds.includes(p.id));
          return room ? (room.number ?? tr("umrah.rooms.provisional", { number: String(room.position) })) : null;
        },
      ];
    }),
    [tr("umrah.manifest.bus"), (p) => p.busNumber],
    ...followed.flatMap((step): CsvColumn<Pilgrim>[] => {
      const name = tr(`labels.followUpStep.${step}`);
      return [
        [name, (p) => tr(`labels.stepState.${stepOf(p, step).state}`)],
        [tr("umrah.csv.stepNumber", { step: name }), (p) => stepOf(p, step).number],
        [tr("umrah.csv.stepDate", { step: name }), (p) => stepOf(p, step).date],
      ];
    }),
  ];
  if (files.size > 0) {
    const gaps = (p: Pilgrim) => (files.get(p.id) ?? []).filter(({ state }) => state !== "ready");
    columns.push([
      tr("umrah.csv.missing"),
      (p) =>
        gaps(p)
          .map(({ document }) => tr(`labels.pilgrimDocument.${document}`))
          .join(tr("common.comma")),
    ]);
  }
  await recordExport("manifest", pkg.pilgrims.length, pkg.name);
  // Characters Windows refuses in file names are replaced.
  downloadCsv(pkg.pilgrims, columns, `manifest_${pkg.name.replace(/[\s\\/:*?"<>|]+/g, "_")}`);
}
