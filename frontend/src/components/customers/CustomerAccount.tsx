"use client";

import { useState } from "react";
import Link from "next/link";
import { MessageCircle, Printer, Wallet } from "lucide-react";
import { useTranslations } from "use-intl";
import { STATUS_STYLE as BOOKING_STATUS_STYLE } from "@/components/bookings/booking-utils";
import { CardCell, CardRow, CardTable, CardTableBody, CardTableHeader, CardTableStatus } from "@/components/data/CardTable";
import { Day } from "@/components/data/Day";
import { ReadFailed } from "@/components/data/ReadFailed";
import { Section } from "@/components/data/Section";
import { VoucherPrint } from "@/components/finance/VoucherPrint";
import { SignedAmount, StatusBadge } from "@/components/finance/finance-utils";
import { useDebtReminder } from "@/components/finance/use-debt-reminder";
import { DueLines } from "@/components/payments/DueLines";
import { useSessionUser } from "@/components/shell/SessionContext";
import { useSelectedBranch } from "@/components/shell/use-shown-branch";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { TableHead } from "@/components/ui/table";
import { isAgencyAdmin } from "@/lib/api/queries";
import type { AccountBooking, CustomerAccount, LedgerEntry } from "@/lib/api/types";
import { isolated, subtractMoney } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { useNotes } from "@/lib/notes";
import { cn } from "cn";

/** What was sold, in a few words: "Vol · Istanbul", "Omra · Programme de mars". */
export function useServiceName() {
  const labels = useTranslations("labels");
  const finance = useTranslations("finance");
  return ({ bookingType, title }: AccountBooking) =>
    [bookingType ? labels(`bookingType.${bookingType}`) : finance("umrah"), title && isolated(title)].filter(Boolean).join(" · ");
}

/** The page where a booking is; null for one of a branch this person does not see. */
function useBookingPage() {
  const user = useSessionUser();
  const selected = useSelectedBranch();
  const branch = isAgencyAdmin(user) ? selected : (user.branchId ?? "");
  return (b: AccountBooking) => {
    if (b.kind === "umrah") return `/hajj-umrah/${b.packageId}`;
    return branch === "" || b.branch?.id === branch ? `/bookings?q=${encodeURIComponent(b.reference)}` : null;
  };
}

type AccountProps = { account?: CustomerAccount; failed: boolean };

/** Every booking they pay for, whatever its kind: what is still owed first. */
export function CustomerBookings({ account, failed, onPay }: AccountProps & { onPay: (booking: AccountBooking) => void }) {
  const t = useTranslations("customers.page");
  const table = useTranslations("customers.page.table");
  return (
    <Section title={t("bookings")}>
      <CardTable>
        <CardTableHeader>
          <TableHead className="ps-5">{table("service")}</TableHead>
          <TableHead>{table("travelDate")}</TableHead>
          <TableHead>{table("price")}</TableHead>
          <TableHead>{table("remaining")}</TableHead>
          <TableHead>{table("status")}</TableHead>
          <TableHead className="text-center">{table("actions")}</TableHead>
        </CardTableHeader>
        <CardTableBody>
          {!account?.bookings.length ? (
            <CardTableStatus loading={!account && !failed} failed={!account} columns={6} rows={2} empty={t("noBookings")} />
          ) : (
            account.bookings.map((booking) => <BookingRow key={booking.id} booking={booking} onPay={() => onPay(booking)} />)
          )}
        </CardTableBody>
      </CardTable>
    </Section>
  );
}

function BookingRow({ booking: b, onPay }: { booking: AccountBooking; onPay: () => void }) {
  const t = useTranslations("customers.page");
  const table = useTranslations("customers.page.table");
  const profile = useTranslations("customers.profile");
  const debts = useTranslations("finance.debts");
  const labels = useTranslations("labels");
  const money = useMoney();
  const serviceName = useServiceName();
  const page = useBookingPage()(b);
  const reminder = useDebtReminder()(b);
  const bookings = useTranslations("bookings.row");
  const fee = b.status === "cancelled" ? subtractMoney(b.paidAmount, b.refundDue) : 0;
  const reference = "block w-fit font-mono text-xs font-bold";
  return (
    <CardRow className={cn(b.status === "cancelled" && "bg-muted")}>
      <CardCell layout="title" className="max-w-64 ps-5 whitespace-normal">
        <p className="text-sm font-bold text-gray-900">{serviceName(b)}</p>
        {page ? (
          <Link href={page} dir="ltr" className={cn(reference, "text-blue-700 hover:underline")}>
            {b.reference}
          </Link>
        ) : (
          <>
            <bdi dir="ltr" className={cn(reference, "text-gray-600")}>
              {b.reference}
            </bdi>
            {b.branch && <p className="text-xs text-gray-500">{t("otherBranch", { name: isolated(b.branch.name) })}</p>}
          </>
        )}
      </CardCell>
      <CardCell label={table("travelDate")} className="text-gray-600">
        <Day date={b.date} />
      </CardCell>
      <CardCell label={table("price")} className="font-bold text-gray-900">
        {money(b.total)}
      </CardCell>
      <CardCell label={table("remaining")}>
        {b.refundDue > 0 && (
          <p className="max-w-40 text-sm font-bold whitespace-normal text-orange-700 as-cards:max-w-none">
            {profile("toGiveBack", { amount: money(b.refundDue) })}
          </p>
        )}
        {b.remaining > 0 && <p className="font-bold text-gray-900">{money(b.remaining)}</p>}
        {b.remaining <= 0 && b.refundDue <= 0 && fee <= 0 && (
          <p className={b.status === "cancelled" ? "text-gray-500" : "text-green-700"}>{b.status === "cancelled" ? "—" : profile("settled")}</p>
        )}
        {/* Kept by the agency: with it, the rows add up to the total above. */}
        {fee > 0 && <p className="text-xs text-gray-600">{bookings("fee", { amount: money(fee) })}</p>}
        <DueLines late={b.late} next={b.next} remaining={b.remaining} />
      </CardCell>
      <CardCell label={table("status")}>
        {b.status ? (
          <Badge variant="outline" className={cn("font-bold", BOOKING_STATUS_STYLE[b.status])}>
            {labels(`bookingStatus.${b.status}`)}
          </Badge>
        ) : (
          <span className="text-xs text-gray-600">{t("places", { count: b.places ?? 0 })}</span>
        )}
      </CardCell>
      {/* An empty cell would still draw a line across the card. */}
      <CardCell layout="actions" className={cn(b.remaining <= 0 && "as-cards:hidden")}>
        {b.remaining > 0 && (
          <div className="flex items-center justify-center gap-1">
            <Button size="sm" variant="outline" onClick={onPay} aria-label={debts("payLabel", { reference: b.reference })}>
              <Wallet aria-hidden /> {debts("pay")}
            </Button>
            {reminder && (
              <Button asChild variant="ghost" size="icon-sm" title={debts("remind")} className="hover:bg-green-50 hover:text-green-700">
                <a href={reminder} target="_blank" rel="noreferrer" aria-label={debts("remindLabel", { name: b.customerName })}>
                  <MessageCircle aria-hidden />
                </a>
              </Button>
            )}
          </div>
        )}
      </CardCell>
    </CardRow>
  );
}

/** Every payment and refund this person may read, each with its receipt. */
export function CustomerPayments({ account, failed }: AccountProps) {
  const t = useTranslations("customers.page");
  const [printing, setPrinting] = useState<LedgerEntry | null>(null);
  return (
    <Section title={t("payments")}>
      <div className="p-5">
        {!account ? (
          failed ? (
            <ReadFailed />
          ) : (
            <Skeleton className="h-16 w-full" />
          )
        ) : (
          <>
            {account.entries.length === 0 && account.hidden === 0 && (
              <p className="py-4 text-center text-sm text-muted-foreground">{t("noPayments")}</p>
            )}
            <ul className="space-y-2">
              {account.entries.map((entry) => (
                <PaymentRow key={entry.id} entry={entry} onPrint={() => setPrinting(entry)} />
              ))}
            </ul>
            {account.hidden > 0 && <p className="mt-3 text-xs text-muted-foreground">{t("hidden", { count: account.hidden })}</p>}
          </>
        )}
      </div>
      {printing && <VoucherPrint key={printing.id} entry={printing} onDone={() => setPrinting(null)} />}
    </Section>
  );
}

function PaymentRow({ entry, onPrint }: { entry: LedgerEntry; onPrint: () => void }) {
  const t = useTranslations("finance.table");
  const page = useTranslations("customers.page");
  const labels = useTranslations("labels");
  const notes = useNotes()(entry);
  const dead = entry.status === "voided" || entry.status === "bounced";
  return (
    <li className={cn("flex items-center justify-between gap-3 rounded-xl border p-3", dead && "bg-muted")}>
      <div className="min-w-0 space-y-0.5">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <SignedAmount type={entry.type} status={entry.status} amount={entry.amount} />
          <span className="text-sm text-gray-700">{labels(`transactionCategory.${entry.category}`)}</span>
          {entry.status !== "confirmed" && <StatusBadge status={entry.status} />}
        </p>
        <p className="text-xs text-gray-500">
          <Day date={entry.date} /> · {labels(`paymentMethod.${entry.method}`)} ·{" "}
          <bdi dir="ltr" className="font-mono whitespace-nowrap">
            {entry.reference}
          </bdi>
          {entry.createdBy && ` · ${isolated(entry.createdBy.name)}`}
        </p>
        {entry.ref && (
          <p className="text-xs text-gray-500">
            {page(entry.bookingId || entry.umrahBookingId ? "forBooking" : "forRef")}{" "}
            <bdi dir="ltr" className="font-mono font-bold whitespace-nowrap">
              {entry.ref}
            </bdi>
          </p>
        )}
        {notes && <p className="text-xs text-gray-500 wrap-anywhere">{notes}</p>}
        {entry.statusNote && (
          <p className="text-xs font-medium text-gray-700">{t(entry.status === "voided" ? "voidReason" : "bankNote", { note: entry.statusNote })}</p>
        )}
      </div>
      {!dead && (
        <Button
          variant="outline"
          size="sm"
          className="shrink-0"
          onClick={onPrint}
          aria-label={t("printLabel", { reference: entry.reference })}
          title={t("print")}
        >
          <Printer aria-hidden /> <span className="max-sm:sr-only">{page("receipt")}</span>
        </Button>
      )}
    </li>
  );
}
