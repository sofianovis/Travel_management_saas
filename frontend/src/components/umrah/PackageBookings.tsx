"use client";

import { CardCell, CardRow, CardTable, CardTableBody, CardTableHeader } from "@/components/data/CardTable";
import { useState } from "react";
import { CalendarClock, FileText, MessageCircle, UserMinus, Wallet } from "lucide-react";
import { useTranslations } from "use-intl";
import { PaymentBadge } from "@/components/bookings/booking-utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { TableHead } from "@/components/ui/table";
import type { UmrahBooking, UmrahPackageDetail } from "@/lib/api/types";
import { businessToday, isolated, subtractMoney } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { missingDeposit } from "@/lib/umrah/terms";
import { useBookingMessageUrl } from "./umrah-utils";
import { useSignContract } from "./use-sign-contract";

/** The package's bookings: who pays, for whom, and what is still due. */
export function PackageBookings({
  pkg,
  followContracts,
  onPay,
  onDates,
  onWithdraw,
  onContract,
}: {
  pkg: UmrahPackageDetail;
  /** The agency asks for signed contracts: each booking has its tick. */
  followContracts: boolean;
  onPay: (booking: UmrahBooking) => void;
  /** The payment dates of what is left to pay. */
  onDates: (booking: UmrahBooking) => void;
  onWithdraw: (booking: UmrahBooking) => void;
  /** Prints one contract for everyone on the booking. */
  onContract: (booking: UmrahBooking) => void;
}) {
  const t = useTranslations("umrah.bookings");
  const terms = useTranslations("umrahTerms.list");
  const common = useTranslations("common");
  const money = useMoney();
  const bookingMessageUrl = useBookingMessageUrl();
  if (pkg.bookings.length === 0) return <p className="py-16 text-center text-sm text-muted-foreground">{t("empty")}</p>;

  return (
    <CardTable>
      <CardTableHeader>
        <TableHead className="ps-6">{t("reference")}</TableHead>
        <TableHead>{t("payer")}</TableHead>
        <TableHead>{t("pilgrims")}</TableHead>
        <TableHead>{t("total")}</TableHead>
        <TableHead>{t("paid")}</TableHead>
        <TableHead>{t("due")}</TableHead>
        <TableHead className="text-center">{t("actions")}</TableHead>
      </CardTableHeader>
      <CardTableBody>
        {pkg.bookings.map((b) => {
          const whatsapp = bookingMessageUrl(b, pkg);
          // Money to give back is not a fee, even while the agency still holds it.
          const fees = subtractMoney(b.cancellationFees, b.refundDue);
          const pilgrims = pkg.pilgrims.filter((p) => p.bookingId === b.id);
          const names = pilgrims.map((p) => p.name);
          return (
            <CardRow key={b.id}>
              <CardCell layout="title" className="ps-6">
                <p dir="ltr" className="text-page-start font-mono text-sm font-bold text-gray-800">
                  {b.reference}
                </p>
                <p className="mt-0.5 text-xs text-gray-500">
                  <span dir="ltr">{businessToday(new Date(b.createdAt))}</span>
                  {b.createdBy && ` · ${b.createdBy.name}`}
                </p>
              </CardCell>
              <CardCell label={t("payer")}>
                <p className="font-bold text-gray-900">{b.customer.name}</p>
                {b.customer.phone && (
                  <p dir="ltr" className="mt-0.5 text-page-start font-mono text-xs text-gray-500">
                    {b.customer.phone}
                  </p>
                )}
                {b.notes && (
                  <p className="mt-0.5 max-w-56 truncate text-xs text-gray-500" title={b.notes}>
                    {b.notes}
                  </p>
                )}
              </CardCell>
              <CardCell label={t("pilgrims")} className="max-w-64 text-xs whitespace-normal text-gray-600">
                {names.length > 0 ? names.join(common("comma")) : <Badge variant="outline">{t("allLeft")}</Badge>}
                {followContracts && names.length > 0 && (
                  <SignedContract booking={b} signed={pilgrims.filter((p) => p.contractSignedAt).length} total={names.length} />
                )}
              </CardCell>
              <CardCell label={t("total")}>
                <p className="font-bold text-gray-900">{money(b.total)}</p>
                {fees > 0 && (
                  <p className="max-w-32 text-xs whitespace-normal text-gray-500 @max-3xl/table:max-w-none">{t("fees", { amount: money(fees) })}</p>
                )}
              </CardCell>
              <CardCell label={t("paid")} className="text-green-700">
                {money(b.paidAmount)}
                {b.pendingAmount > 0 && (
                  <p className="mt-1 text-xs font-medium text-orange-700">{t("pending", { amount: money(b.pendingAmount) })}</p>
                )}
                {b.refundDue > 0 && <p className="mt-1 text-xs font-bold text-orange-700">{terms("refundDue", { amount: money(b.refundDue) })}</p>}
                {missingDeposit(b) > 0 && (
                  <p className="mt-1 max-w-36 text-xs font-medium whitespace-normal text-orange-700 @max-3xl/table:max-w-none">
                    {terms("missing", { amount: money(subtractMoney(b.deposit, missingDeposit(b))), deposit: money(b.deposit) })}
                  </p>
                )}
              </CardCell>
              <CardCell label={t("due")}>
                {b.total > 0 && <PaymentBadge status={b.paymentStatus} />}
                {b.remaining > 0 && <p className="mt-1 text-xs font-bold text-red-600">{money(b.remaining)}</p>}
                <PaymentDates booking={b} />
                {b.remaining > 0 && (
                  <Button
                    variant="link"
                    size="sm"
                    onClick={() => onDates(b)}
                    aria-label={terms("datesLabel", { reference: b.reference })}
                    className="px-0 text-xs text-gray-700"
                  >
                    <CalendarClock aria-hidden /> {terms("dates")}
                  </Button>
                )}
              </CardCell>
              <CardCell layout="actions">
                <div className="flex items-center justify-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onPay(b)}
                    // Nothing to receive and nothing to give back.
                    disabled={b.remaining <= 0 && b.paidAmount <= 0}
                    aria-label={t("payLabel", { reference: b.reference })}
                  >
                    <Wallet aria-hidden /> {t("pay")}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onWithdraw(b)}
                    disabled={b.places === 0}
                    aria-label={t("withdrawLabel", { reference: b.reference })}
                    className="hover:bg-red-50 hover:text-red-600"
                  >
                    <UserMinus aria-hidden /> {t("withdraw")}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => onContract(b)}
                    disabled={b.places === 0}
                    aria-label={t("contractLabel", { reference: b.reference })}
                    title={t("contractTitle")}
                  >
                    <FileText aria-hidden />
                  </Button>
                  {whatsapp && (
                    <Button variant="ghost" size="icon-sm" asChild className="hover:bg-green-50 hover:text-green-700">
                      <a
                        href={whatsapp}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={t("whatsapp", { name: b.customer.name })}
                        title={t("whatsappTitle")}
                      >
                        <MessageCircle aria-hidden />
                      </a>
                    </Button>
                  )}
                </div>
              </CardCell>
            </CardRow>
          );
        })}
      </CardTableBody>
    </CardTable>
  );
}

/** What is late, and what comes next. */
function PaymentDates({ booking: { late, next } }: { booking: UmrahBooking }) {
  const t = useTranslations("umrahTerms.list");
  const money = useMoney();
  const wrap = "mt-1 max-w-44 text-xs whitespace-normal @max-3xl/table:max-w-none";
  return (
    <>
      {late && <p className={`${wrap} font-medium text-red-600`}>{t("late", { amount: money(late.amount), date: isolated(late.since) })}</p>}
      {next && <p className={`${wrap} text-gray-600`}>{t("next", { amount: money(next.amount), date: isolated(next.dueOn) })}</p>}
    </>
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
    <label className="mt-1.5 flex w-fit cursor-pointer items-center gap-2 py-1 text-gray-800">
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
