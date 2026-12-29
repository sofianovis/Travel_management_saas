"use client";

import { useState } from "react";
import Link from "next/link";
import { PlaneTakeoff, Wallet } from "lucide-react";
import { useTranslations } from "use-intl";
import { CustomerLink } from "@/components/customers/CustomerLink";
import { debtPaymentTarget, FINANCE_KEYS } from "@/components/finance/finance-utils";
import { PaymentDialog } from "@/components/payments/PaymentDialog";
import { Button } from "@/components/ui/button";
import { useDebts, useDepartures, useUmrahSummary } from "@/lib/api/queries";
import type { Debt, Departure } from "@/lib/api/types";
import { addDays, businessToday, daysUntil, isolated, isolatedDay } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { debtGroups, DUE_SOON_DAYS } from "@/lib/payments/due";
import { leavesUnpaid, travelOrder } from "@/lib/payments/travel";
import { passportWarning } from "@/lib/umrah/papers";
import { cn } from "cn";
import { CountBadge, MORE_LINK, Panel, PanelStatus, useDaysAhead } from "./dashboard-utils";

/** Rows before "show all". */
const SHOWN = 6;

/**
 * Who travels within seven days. Those leaving today or tomorrow who still owe
 * money come first: after that, it is hard to collect. An Umrah group is one line.
 */
export function Travelling() {
  const t = useTranslations("dashboard.travel");
  const departures = useDepartures();
  const packages = useUmrahSummary();
  const debts = useDebts();
  const [showAll, setShowAll] = useState(false);
  const [paying, setPaying] = useState<Debt | null>(null);
  const today = businessToday();
  const groups = packages.data
    ?.filter((p) => p.departure !== null && p.departure >= today && p.departure <= addDays(today, DUE_SOON_DAYS) && p.status !== "draft")
    // Infants travel too, without a seat. A group with nobody in it does not leave.
    .map((p) => ({ ...p, travellers: p.booked + p.infants, unpaid: debts.data?.filter((debt) => debt.packageId === p.id) }))
    .filter((p) => p.travellers > 0);
  const leaving = debtGroups(debts.data ?? [], today).leaving.debts.length;
  const people = departures.data && travelOrder(departures.data, today);
  const row = (b: Departure) => <TravelRow key={b.id} booking={b} debt={debts.data?.find(({ id }) => id === b.id)} onPay={setPaying} />;
  // Both lists, or neither: half of it would look like all of it.
  const rows = people &&
    groups && [
      ...people.filter((b) => leavesUnpaid(b, today)).map(row),
      ...groups.map(({ id, name, departure, travellers, unpaid }) => (
        <GroupRow key={id} id={id} name={name} departure={departure ?? today} travellers={travellers} unpaid={unpaid} />
      )),
      ...people.filter((b) => !leavesUnpaid(b, today)).map(row),
    ];

  return (
    <Panel
      title={t("title")}
      icon={PlaneTakeoff}
      tone="text-purple-700"
      aside={<CountBadge count={rows?.length} tone="bg-purple-50 text-purple-700" />}
    >
      <PanelStatus query={{ data: rows, isError: departures.isError || packages.isError }} empty={t("empty")} />
      <ul className="divide-y divide-gray-100">{rows?.slice(0, showAll ? undefined : SHOWN)}</ul>
      {rows && rows.length > SHOWN && (
        <button type="button" aria-expanded={showAll} onClick={() => setShowAll(!showAll)} className={cn(MORE_LINK, "w-full hover:underline")}>
          {showAll ? t("less") : t("more", { count: rows.length })}
        </button>
      )}
      {leaving > 0 && (
        <Link href="/finance?open=debts&due=leaving" className={cn(MORE_LINK, "text-red-700 hover:underline")}>
          {t("unpaidNow", { count: leaving })}
        </Link>
      )}
      <PaymentDialog target={paying && debtPaymentTarget(paying)} invalidate={FINANCE_KEYS} onClose={() => setPaying(null)} />
    </Panel>
  );
}

function TravelRow({ booking: b, debt, onPay }: { booking: Departure; debt?: Debt; onPay: (debt: Debt) => void }) {
  const t = useTranslations("dashboard.travel");
  const debts = useTranslations("finance.debts");
  const labels = useTranslations("labels");
  const money = useMoney();
  const ahead = useDaysAhead();
  const urgent = leavesUnpaid(b, businessToday());
  const passport = passportWarning({ ...b, passportExpected: null }, { departure: b.date, returnDate: b.returnDate });
  return (
    <li className={cn("flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3 text-sm", urgent && "-mx-3 rounded-lg bg-red-50 px-3")}>
      <div className="min-w-40 flex-1">
        <CustomerLink id={b.customerId} name={b.customerName} />
        <p className="text-gray-600">
          {labels(`bookingType.${b.type}`)}
          {b.destination && ` ${isolated(b.destination)}`} · <b className="font-medium whitespace-nowrap">{ahead(daysUntil(b.date))}</b>
        </p>
        <p>
          <Link href={`/bookings?q=${encodeURIComponent(b.reference)}`} dir="ltr" className="font-mono text-sm text-blue-700 hover:underline">
            {b.reference}
          </Link>
          {b.status === "pending" && <span className="text-xs font-medium text-orange-700"> · {labels("bookingStatus.pending")}</span>}
        </p>
        {passport && b.passportExpiry && !b.passportRenewing && (
          <p className={cn("text-xs font-medium", passport.serious ? "text-red-700" : "text-orange-700")}>
            {t(b.passportExpiry < businessToday() ? "passportEnded" : "passport", { date: isolatedDay(b.passportExpiry) })}
          </p>
        )}
        {b.passportRenewing && <p className="text-xs font-medium text-orange-700">{t("renewing")}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {b.remaining > 0 ? (
          <span className={cn("rounded-full px-3 py-1 text-xs font-bold", urgent ? "bg-red-100 text-red-800" : "bg-orange-50 text-orange-800")}>
            {t("left", { amount: money(b.remaining) })}
          </span>
        ) : (
          <span className="rounded-full bg-green-50 px-3 py-1 text-xs font-bold text-green-700">{t("paid")}</span>
        )}
        {debt && (
          <Button
            size="icon"
            variant="secondary"
            onClick={() => onPay(debt)}
            title={debts("pay")}
            aria-label={debts("payLabel", { reference: b.reference })}
          >
            <Wallet aria-hidden />
          </Button>
        )}
      </div>
    </li>
  );
}

function GroupRow({ id, name, departure, travellers, unpaid }: { id: string; name: string; departure: string; travellers: number; unpaid?: Debt[] }) {
  const t = useTranslations("dashboard.travel");
  const ahead = useDaysAhead();
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3 text-sm">
      <div className="min-w-40 flex-1">
        <Link href={`/hajj-umrah/${id}`} className="font-bold text-gray-900 hover:underline">
          {name}
        </Link>
        <p className="text-gray-600">
          {t("group", { count: travellers })} · <b className="font-medium whitespace-nowrap">{ahead(daysUntil(departure))}</b>
        </p>
      </div>
      {unpaid && (
        <span
          className={cn("rounded-full px-3 py-1 text-xs font-bold", unpaid.length ? "bg-orange-50 text-orange-800" : "bg-green-50 text-green-700")}
        >
          {unpaid.length ? t("groupLeft", { count: unpaid.length }) : t("paid")}
        </span>
      )}
    </li>
  );
}
