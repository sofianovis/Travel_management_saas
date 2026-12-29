"use client";

import { CardCell, CardTable, CardTableBody, CardTableHeader, CardTableStatus, ShortCardRow } from "@/components/data/CardTable";
import { useState } from "react";
import { CalendarClock, FileText, MessageCircle, UserMinus, UserPlus, Users, Wallet } from "lucide-react";
import { useTranslations } from "use-intl";
import { PaymentBadge } from "@/components/bookings/booking-utils";
import { Day } from "@/components/data/Day";
import { RowAction, RowMenu } from "@/components/data/RowAction";
import { NothingYet } from "@/components/data/NothingYet";
import { PhoneLink } from "@/components/data/PhoneLink";
import { CustomerLink } from "@/components/customers/CustomerLink";
import { SearchInput } from "@/components/form/SearchInput";
import { DueLines, LINE } from "@/components/payments/DueLines";
import { useShortDue } from "@/components/payments/use-short-due";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { TableHead } from "@/components/ui/table";
import type { UmrahBooking, UmrahPackageDetail } from "@/lib/api/types";
import { businessToday, isolated, subtractMoney } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { missingDeposit } from "@/lib/umrah/terms";
import { cn } from "cn";
import { useBookingMessageUrl } from "./umrah-utils";
import { useSignContract } from "./use-sign-contract";

/** Above the bookings: those with a late payment only, and the search. */
export function BookingFilters({
  late,
  onlyLate,
  onOnlyLate,
  search,
  onSearch,
}: {
  /** How many have a late payment. */
  late: number;
  onlyLate: boolean;
  onOnlyLate: (on: boolean) => void;
  search: string;
  onSearch: (text: string) => void;
}) {
  const t = useTranslations("umrah.bookings");
  return (
    <div className="flex items-center justify-end gap-3">
      {(late > 0 || onlyLate) && (
        <button
          type="button"
          aria-pressed={onlyLate}
          onClick={() => onOnlyLate(!onlyLate)}
          className={cn(
            "shrink-0 rounded-full border border-red-200 bg-red-50 px-3 py-1 text-xs font-bold text-red-700 outline-none focus-visible:ring-2 focus-visible:ring-ring",
            onlyLate && "ring-2 ring-ring",
          )}
        >
          {t("late", { count: late })}
        </button>
      )}
      <SearchInput value={search} onChange={onSearch} label={t("search")} placeholder={t("searchHint")} className="min-w-0 flex-1 md:max-w-72" />
    </div>
  );
}

/** The package's bookings: who pays, for whom, and what is still due. */
export function PackageBookings({
  pkg,
  shown,
  followContracts,
  onBook,
  onPay,
  onDates,
  onWithdraw,
  onContract,
}: {
  pkg: UmrahPackageDetail;
  /** Those found by the search and the filter. */
  shown: readonly UmrahBooking[];
  /** The agency asks for signed contracts: each booking has its tick. */
  followContracts: boolean;
  /** Another booking on this programme; left out when it takes no more. */
  onBook?: () => void;
  onPay: (booking: UmrahBooking) => void;
  /** The payment dates of what is left to pay. */
  onDates: (booking: UmrahBooking) => void;
  onWithdraw: (booking: UmrahBooking) => void;
  /** Prints one contract for everyone on the booking. */
  onContract: (booking: UmrahBooking) => void;
}) {
  const t = useTranslations("umrah.bookings");
  const book = useTranslations("umrah.package");
  const terms = useTranslations("umrahTerms.list");
  const common = useTranslations("common");
  const money = useMoney();
  const list = useTranslations("common.list");
  const shortDue = useShortDue();
  const bookingMessageUrl = useBookingMessageUrl();
  if (pkg.bookings.length === 0)
    return (
      <div className="py-12">
        <NothingYet text={t("empty")}>
          {onBook && (
            <Button onClick={onBook}>
              <UserPlus aria-hidden /> {book("book")}
            </Button>
          )}
        </NothingYet>
      </div>
    );

  return (
    <CardTable wide>
      <CardTableHeader>
        <TableHead className="ps-6">{t("reference")}</TableHead>
        <TableHead>{t("payer")}</TableHead>
        <TableHead>{t("pilgrims")}</TableHead>
        <TableHead>{t("total")}</TableHead>
        <TableHead>{t("paid")}</TableHead>
        <TableHead>{t("due")}</TableHead>
        <TableHead className="text-center">{t("actions")}</TableHead>
      </CardTableHeader>
      <CardTableBody short>
        {shown.length === 0 && <CardTableStatus loading={false} columns={7} empty={t("noMatch")} />}
        {shown.map((b) => {
          const whatsapp = bookingMessageUrl(b, pkg);
          // Money to give back is not a fee, even while the agency still holds it.
          const fees = subtractMoney(b.cancellationFees, b.refundDue);
          const pilgrims = pkg.pilgrims.filter((p) => p.bookingId === b.id);
          const names = pilgrims.map((p) => p.name);
          return (
            <ShortCardRow
              key={b.id}
              short={{
                icon: <Users aria-hidden className="size-4" />,
                title: b.customer.name,
                line: names.length > 0 ? t("count", { count: names.length }) : t("allLeft"),
                ...shortDue(b),
              }}
            >
              <CardCell layout="title" className="ps-6">
                <p dir="ltr" className="text-page-start font-mono text-sm font-bold text-gray-800">
                  {b.reference}
                </p>
                <p className="mt-0.5 text-xs text-gray-500">
                  <Day date={businessToday(new Date(b.createdAt))} />
                  {b.createdBy && ` · ${b.createdBy.name}`}
                </p>
              </CardCell>
              <CardCell label={t("payer")}>
                <CustomerLink id={b.customer.id} name={b.customer.name} className="as-cards:ms-auto" />
                <PhoneLink phone={b.customer.phone} name={b.customer.name} className="mt-0.5 as-cards:ms-auto" />
                {b.notes && (
                  <p className="mt-0.5 max-w-56 truncate text-xs text-gray-500" title={b.notes}>
                    {b.notes}
                  </p>
                )}
              </CardCell>
              <CardCell label={t("pilgrims")} className="max-w-64 text-sm whitespace-normal text-gray-600">
                {names.length > 0 ? (
                  <p>
                    {names.length > 1 && <b className="font-bold text-gray-900 as-cards:hidden">{names.length} · </b>}
                    {names.join(common("comma"))}
                  </p>
                ) : (
                  <Badge variant="outline">{t("allLeft")}</Badge>
                )}
                {followContracts && names.length > 0 && (
                  <SignedContract booking={b} signed={pilgrims.filter((p) => p.contractSignedAt).length} total={names.length} />
                )}
              </CardCell>
              <CardCell label={t("total")}>
                <p className="font-bold text-gray-900">{money(b.total)}</p>
                {fees > 0 && (
                  <p className="max-w-32 text-xs whitespace-normal text-gray-500 as-cards:max-w-none">{t("fees", { amount: money(fees) })}</p>
                )}
              </CardCell>
              <CardCell label={t("paid")} className="text-green-700">
                {money(b.paidAmount)}
                {b.pendingAmount > 0 && (
                  <p className="mt-1 text-xs font-medium text-orange-700">{t("pending", { amount: money(b.pendingAmount) })}</p>
                )}
                {b.refundDue > 0 && <p className="mt-1 text-xs font-bold text-orange-700">{terms("refundDue", { amount: money(b.refundDue) })}</p>}
                {missingDeposit(b) > 0 && (
                  <p className="mt-1 max-w-36 text-xs font-medium whitespace-normal text-orange-700 as-cards:max-w-none">
                    {terms("missing", { amount: money(subtractMoney(b.deposit, missingDeposit(b))), deposit: money(b.deposit) })}
                  </p>
                )}
              </CardCell>
              <CardCell label={t("due")}>
                <div className={LINE}>
                  {b.remaining > 0 && <p className="font-bold text-gray-900 as-cards:hidden">{money(b.remaining)}</p>}
                  {b.total > 0 && <PaymentBadge status={b.paymentStatus} />}
                  {b.remaining > 0 && <p className="mt-1 text-sm font-bold text-gray-700 as-table:hidden">{money(b.remaining)}</p>}
                </div>
                <div className={LINE}>
                  <DueLines late={b.late} next={b.next} remaining={b.remaining} />
                  {b.remaining > 0 && (
                    <Button
                      variant="link"
                      size="sm"
                      onClick={() => onDates(b)}
                      aria-label={terms("datesLabel", { reference: b.reference })}
                      title={terms("dates")}
                      className="px-0 text-xs text-gray-700 as-table:size-6"
                    >
                      <CalendarClock aria-hidden /> <span className="as-table:hidden">{terms("dates")}</span>
                    </Button>
                  )}
                </div>
              </CardCell>
              <CardCell layout="actions">
                <div className="flex items-center justify-center gap-1 as-cards:flex-wrap">
                  <Button variant="outline" size="sm" onClick={() => onPay(b)} aria-label={t("payLabel", { reference: b.reference })}>
                    <Wallet aria-hidden /> {t("pay")}
                  </Button>
                  <RowAction
                    icon={<FileText aria-hidden />}
                    word={t("contractWord")}
                    label={t("contractLabel", { reference: b.reference })}
                    title={t("contractTitle")}
                    onClick={() => onContract(b)}
                    disabled={b.places === 0}
                  />
                  {whatsapp && (
                    <RowAction
                      icon={<MessageCircle aria-hidden />}
                      word={list("whatsapp")}
                      label={t("whatsapp", { name: b.customer.name })}
                      title={t("whatsappTitle")}
                      href={whatsapp}
                      className="hover:bg-green-50 hover:text-green-700"
                    />
                  )}
                  {b.places > 0 && (
                    <RowMenu label={t("more", { reference: isolated(b.reference) })}>
                      <DropdownMenuItem variant="destructive" onSelect={() => onWithdraw(b)}>
                        <UserMinus aria-hidden /> {t("withdrawLabel", { reference: isolated(b.reference) })}
                      </DropdownMenuItem>
                    </RowMenu>
                  )}
                </div>
              </CardCell>
            </ShortCardRow>
          );
        })}
      </CardTableBody>
    </CardTable>
  );
}

/** One contract signed for everyone on the booking. When some signed alone, a tick adds the others. */
function SignedContract({ booking, signed, total }: { booking: UmrahBooking; signed: number; total: number }) {
  const t = useTranslations("umrah.bookings");
  const sign = useSignContract(booking.packageId);
  const [busy, setBusy] = useState(false);
  const change = async (on: boolean) => {
    setBusy(true);
    await sign(booking.id, on);
    setBusy(false);
  };
  return (
    <label className="flex w-fit cursor-pointer items-center gap-2 py-0.5 text-gray-800 as-cards:mt-1.5 as-cards:py-1">
      <Checkbox
        checked={signed === total}
        disabled={busy}
        onCheckedChange={(on) => void change(on === true)}
        aria-label={t("signedLabel", { reference: booking.reference })}
      />
      {signed > 0 && signed < total ? t("signedSome", { signed, total }) : t("signed")}
    </label>
  );
}
