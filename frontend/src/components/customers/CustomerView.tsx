"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarClock,
  CircleDollarSign,
  Edit2,
  MessageCircle,
  NotebookPen,
  Phone,
  Receipt,
  TicketPlus,
  User,
  Wallet,
} from "lucide-react";
import { useTranslations } from "use-intl";
import { SecureImage } from "@/components/SecureImage";
import { BookingFormDialog, type BookingFormTarget } from "@/components/bookings/BookingFormDialog";
import { Day } from "@/components/data/Day";
import { ReadFailed } from "@/components/data/ReadFailed";
import { StatCard, StatGrid } from "@/components/data/StatCard";
import { FINANCE_KEYS, paymentEndpoint } from "@/components/finance/finance-utils";
import { LateNote } from "@/components/payments/LateNote";
import { PaymentDialog } from "@/components/payments/PaymentDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { errorMessage } from "@/lib/api/client";
import { useCustomer, useCustomerAccount } from "@/lib/api/queries";
import type { AccountBooking, CustomerAccount, CustomerDetail } from "@/lib/api/types";
import { businessToday, daysUntil, isolated, isolatedDay, telUrl, whatsappUrl } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { useStoredLabels } from "@/lib/i18n/use-stored-labels";
import { useGoTo } from "@/lib/use-back-button";
import { askedNow } from "@/lib/payments/due";
import { cn } from "cn";
import { CustomerBookings, CustomerPayments, useServiceName } from "./CustomerAccount";
import { CustomerFormDialog, type CustomerFormTarget } from "./CustomerFormDialog";
import {
  BlacklistNotice,
  ContactSection,
  FamilySection,
  HealthSection,
  IdentitySection,
  NotesSection,
  ScansSection,
  TripsSection,
} from "./customer-sections";
import { CustomerTypeBadge, passportState } from "./customer-utils";

/**
 * A customer's page (docs/CUSTOMER_PAGE.md): what they owe and since when,
 * the actions staff need while the customer waits, every booking and payment,
 * then the file itself.
 */
export function CustomerView({ id }: { id: string }) {
  const t = useTranslations("customers.page");
  const profile = useTranslations("customers.profile");
  const { data: customer, error } = useCustomer(id);
  return (
    <div>
      <Button variant="ghost" size="sm" asChild className="mb-4">
        <Link href="/customers">
          <ArrowLeft aria-hidden className="rtl:rotate-180" /> {t("all")}
        </Link>
      </Button>
      {customer ? (
        <CustomerContent customer={customer} />
      ) : error ? (
        <ReadFailed error={error} className="rounded-2xl border bg-card py-16">
          {errorMessage(error, profile("loadFailed"))}
        </ReadFailed>
      ) : (
        <div className="space-y-6">
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-80 w-full" />
        </div>
      )}
    </div>
  );
}

function CustomerContent({ customer }: { customer: CustomerDetail }) {
  const t = useTranslations("customers.page");
  const goTo = useGoTo();
  const { data: account, isError } = useCustomerAccount(customer.id);
  const [form, setForm] = useState<CustomerFormTarget | null>(null);
  const [booking, setBooking] = useState<BookingFormTarget | null>(null);
  const [paying, setPaying] = useState<AccountBooking | null>(null);
  const [choosing, setChoosing] = useState(false);

  const owed = account?.bookings.filter(({ remaining }) => remaining > 0) ?? [];

  return (
    <>
      <BlacklistNotice customer={customer} />
      <Header
        customer={customer}
        // One booking owed is opened at once; with several, staff say which one is paid.
        onCollect={owed.length === 0 ? undefined : () => (owed.length === 1 ? setPaying(owed[0]) : setChoosing(true))}
        onBook={() => setBooking({ kind: "create", customer })}
        onEdit={() => setForm({ kind: "edit", customer })}
      />
      <Figures account={account} failed={isError} />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="min-w-0 space-y-6 xl:col-span-2">
          <CustomerBookings account={account} failed={isError} onPay={setPaying} />
          <CustomerPayments account={account} failed={isError} />
          <TripsSection customer={customer} />
        </div>
        {/* Under the bookings on a tablet, two cards beside each other. */}
        <div className="min-w-0 space-y-6">
          <NotesSection
            customer={customer}
            action={
              <Button variant="outline" size="sm" className="mt-4" onClick={() => setForm({ kind: "edit", customer, tab: "notes" })}>
                <NotebookPen aria-hidden /> {t("addNote")}
              </Button>
            }
          />
          {customer.type !== "Corporate" && <IdentitySection customer={customer} />}
          <ContactSection customer={customer} />
          <FamilySection customer={customer} />
          {customer.type !== "Corporate" && <HealthSection customer={customer} />}
          <ScansSection customer={customer} />
        </div>
      </div>

      <CollectDialog
        bookings={choosing ? owed : null}
        onChoose={(chosen) => {
          setChoosing(false);
          setPaying(chosen);
        }}
        onClose={() => setChoosing(false)}
      />
      <PaymentDialog
        target={
          paying && {
            id: paying.id,
            reference: paying.reference,
            customerName: paying.customerName,
            phone: paying.phone,
            shown: paying,
            asked: askedNow(paying),
            method: paying.paymentMethod,
            endpoint: paymentEndpoint(paying),
          }
        }
        invalidate={FINANCE_KEYS}
        onClose={() => setPaying(null)}
      />
      <BookingFormDialog target={booking} onClose={() => setBooking(null)} />
      <CustomerFormDialog target={form} onClose={() => setForm(null)} onOpenCustomer={(id) => goTo(`/customers/${id}`)} />
    </>
  );
}

function Header({
  customer,
  onCollect,
  onBook,
  onEdit,
}: {
  customer: CustomerDetail;
  /** Left out while they owe nothing. */
  onCollect?: () => void;
  onBook: () => void;
  onEdit: () => void;
}) {
  const t = useTranslations("customers.page");
  const profile = useTranslations("customers.profile");
  const common = useTranslations("common");
  const stored = useStoredLabels();
  const call = telUrl(customer.phone || customer.whatsapp);
  const whatsapp = whatsappUrl(customer.whatsapp || customer.phone);
  const name = isolated(customer.name);
  return (
    <section className="mb-6 rounded-2xl border border-gray-100 bg-card p-4 shadow-sm sm:p-6">
      <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-start">
        <div className="flex min-w-0 items-start gap-4">
          <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border bg-gray-100">
            {customer.photoFile ? (
              <SecureImage
                fileId={customer.photoFile.id}
                alt={profile("photoAlt", { name: customer.name })}
                className="size-full object-cover"
                fallback={<User size={32} className="text-gray-500" />}
              />
            ) : (
              <User size={32} className="text-gray-500" aria-hidden />
            )}
          </div>
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-gray-800 wrap-anywhere sm:text-2xl">{customer.name}</h1>
            {customer.nameLatin && (
              <p dir="ltr" className="mt-0.5 text-page-start font-mono text-sm tracking-wider text-gray-500 uppercase wrap-anywhere">
                {customer.nameLatin}
              </p>
            )}
            {customer.phone && (
              <p dir="ltr" className="mt-1 text-page-start font-mono text-sm text-gray-700">
                {customer.phone}
              </p>
            )}
            <div className="mt-2 flex flex-wrap gap-2">
              <CustomerTypeBadge type={customer.type} />
              {customer.tags.map((tag) => (
                <Badge key={tag} variant="outline" className="font-bold text-gray-700">
                  {stored.tag(tag)}
                </Badge>
              ))}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {onCollect && (
            <Button onClick={onCollect}>
              <Wallet aria-hidden /> {t("collect")}
            </Button>
          )}
          <Button variant={onCollect ? "outline" : "default"} onClick={onBook}>
            <TicketPlus aria-hidden /> {t("book")}
          </Button>
          {call && (
            <Button asChild variant="outline">
              <a href={call} aria-label={t("callLabel", { name })}>
                <Phone aria-hidden /> {t("call")}
              </a>
            </Button>
          )}
          {whatsapp && (
            <Button asChild variant="outline" className="hover:bg-green-50 hover:text-green-700">
              <a href={whatsapp} target="_blank" rel="noopener noreferrer" aria-label={t("whatsappLabel", { name })}>
                <MessageCircle aria-hidden /> {t("whatsapp")}
              </a>
            </Button>
          )}
          <Button variant="ghost" onClick={onEdit}>
            <Edit2 aria-hidden /> {common("edit")}
          </Button>
        </div>
      </div>
      <PassportNotice customer={customer} />
    </section>
  );
}

/** A passport that is over, or ends within six months: many countries refuse it. */
function PassportNotice({ customer }: { customer: CustomerDetail }) {
  const t = useTranslations("customers.page.passport");
  const { passportExpiry } = customer;
  const state = customer.type === "Corporate" ? null : passportState(passportExpiry);
  if (!state || !passportExpiry) return null;
  const days = daysUntil(passportExpiry);
  const date = isolatedDay(passportExpiry);
  return (
    <p
      className={cn(
        "mt-5 rounded-xl border p-3 text-sm font-medium",
        state === "expired" ? "border-red-200 bg-red-50 text-red-800" : "border-orange-200 bg-orange-50 text-orange-800",
      )}
    >
      {state === "expired" ? t("expired", { days: -days, date }) : t("soon", { days, date })}{" "}
      {customer.passportRenewing ? t("renewing") : state === "expired" && t("renew")}
    </p>
  );
}

/** What they owe and until when, in the words of the other pages. */
function Figures({ account, failed }: { account?: CustomerAccount; failed: boolean }) {
  const t = useTranslations("customers.page");
  const profile = useTranslations("customers.profile");
  const finance = useTranslations("finance");
  const money = useMoney();
  const asked = account && askedNow(account);
  const days = asked && daysUntil(asked.dueOn, businessToday());
  return (
    <StatGrid columns={4} className="mb-6">
      <StatCard
        icon={<CircleDollarSign aria-hidden />}
        label={t("remaining")}
        value={account && money(account.remaining)}
        tone="bg-gray-100 text-gray-700"
        note={account && account.remaining > 0 && <LateNote amount={account.late?.amount ?? 0} />}
        failed={failed}
      />
      <StatCard
        icon={<CalendarClock aria-hidden />}
        label={asked?.late ? t("lateSince") : t("nextDue")}
        value={account && (asked ? <Day date={asked.dueOn} /> : "—")}
        tone={asked?.late ? "bg-red-50 text-red-600" : "bg-orange-50 text-orange-600"}
        note={
          asked && days !== null && days !== undefined ? (
            <>
              {asked.late ? t("since", { days: -days }) : t("in", { days })}
              {asked.amount !== account.remaining && ` · ${money(asked.amount)}`}
            </>
          ) : (
            account && account.remaining > 0 && t("noDate")
          )
        }
        failed={failed}
      />
      <StatCard
        icon={<Wallet aria-hidden />}
        label={t("paid")}
        value={account && money(account.paid)}
        tone="bg-green-50 text-green-600"
        note={
          account && (
            <>
              {account.pending > 0 && <span className="block text-orange-700">{finance("pending", { amount: money(account.pending) })}</span>}
              {account.refundDue > 0 && (
                <span className="block font-bold text-orange-700">{profile("toGiveBack", { amount: money(account.refundDue) })}</span>
              )}
            </>
          )
        }
        failed={failed}
      />
      <StatCard
        icon={<Receipt aria-hidden />}
        label={t("total")}
        value={account && money(account.total)}
        tone="bg-blue-50 text-blue-600"
        note={account && t("bookingCount", { count: account.bookings.length })}
        failed={failed}
      />
    </StatGrid>
  );
}

/** Which of several bookings the money is for. */
function CollectDialog({
  bookings,
  onChoose,
  onClose,
}: {
  /** Null while closed. */
  bookings: AccountBooking[] | null;
  onChoose: (booking: AccountBooking) => void;
  onClose: () => void;
}) {
  const t = useTranslations("customers.page");
  const money = useMoney();
  const serviceName = useServiceName();
  return (
    <Dialog open={bookings !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="pe-8">{t("collect")}</DialogTitle>
          <DialogDescription>{t("whichBooking")}</DialogDescription>
        </DialogHeader>
        <ul className="space-y-2">
          {bookings?.map((b) => (
            <li key={b.id}>
              <button
                type="button"
                onClick={() => onChoose(b)}
                className="flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-start transition hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-bold">{serviceName(b)}</span>
                  <span className="block text-xs text-gray-500">
                    <bdi dir="ltr" className="font-mono">
                      {b.reference}
                    </bdi>
                    {b.date && " · "}
                    {b.date && <Day date={b.date} />}
                  </span>
                </span>
                <span className="shrink-0 text-end">
                  <span className="block text-sm font-bold whitespace-nowrap">{money(b.remaining)}</span>
                  {b.late && (
                    <span className="block text-xs">
                      <LateNote amount={b.late.amount} />
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
