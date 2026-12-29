"use client";

import { useState } from "react";
import Link from "next/link";
import { PhoneCall, Wallet } from "lucide-react";
import { useTranslations } from "use-intl";
import { CustomerLink } from "@/components/customers/CustomerLink";
import { debtPaymentTarget, FINANCE_KEYS } from "@/components/finance/finance-utils";
import { DebtContact, RemindedLine } from "@/components/payments/DebtContact";
import { PaymentDialog } from "@/components/payments/PaymentDialog";
import { Button } from "@/components/ui/button";
import { useDebts } from "@/lib/api/queries";
import type { Debt } from "@/lib/api/types";
import { businessToday, daysUntil } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { askedNow, callOrder, debtGroups } from "@/lib/payments/due";
import { cn } from "cn";
import { CountBadge, MORE_LINK, Panel, PanelStatus } from "./dashboard-utils";

const SHOWN = 5;

/**
 * Who to call today: payments that are late, then those due within a week.
 * Someone reminded less than three days ago comes after the others.
 */
export function WhoToCall() {
  const t = useTranslations("dashboard.call");
  const money = useMoney();
  const debts = useDebts();
  const [paying, setPaying] = useState<Debt | null>(null);
  const today = businessToday();
  const { late, soon } = debtGroups(debts.data ?? [], today);
  const toCall = debts.data && callOrder(debts.data, today);

  return (
    <Panel
      title={t("title")}
      icon={PhoneCall}
      tone="text-red-600"
      aside={
        <>
          {late.debts.length > 0 && (
            <span className="text-sm">
              {t("late")} <b className="whitespace-nowrap text-red-700">{money(late.amount)}</b>
            </span>
          )}
          <CountBadge count={toCall?.length} tone="bg-red-50 text-red-700" />
        </>
      }
    >
      <PanelStatus query={{ data: toCall, isError: debts.isError }} empty={t("empty")} />
      <ul className="divide-y divide-gray-100">
        {toCall?.slice(0, SHOWN).map((debt) => (
          <CallRow key={debt.id} debt={debt} onPay={() => setPaying(debt)} />
        ))}
      </ul>
      <div className={cn(MORE_LINK, "flex flex-wrap justify-center gap-x-6 gap-y-2")}>
        {late.debts.length > 0 && (
          <Link href="/finance?open=debts&due=late" className="hover:underline">
            {t("allLate", { count: late.debts.length })}
          </Link>
        )}
        {soon.debts.length > 0 && (
          <Link href="/finance?open=debts&due=soon" className="hover:underline">
            {t("allSoon", { count: soon.debts.length })}
          </Link>
        )}
      </div>
      <PaymentDialog target={paying && debtPaymentTarget(paying)} invalidate={FINANCE_KEYS} onClose={() => setPaying(null)} />
    </Panel>
  );
}

function CallRow({ debt, onPay }: { debt: Debt; onPay: () => void }) {
  const t = useTranslations("dashboard.call");
  const debts = useTranslations("finance.debts");
  const money = useMoney();
  const asked = askedNow(debt);
  if (!asked) return null;
  const days = daysUntil(asked.dueOn);
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3 text-sm">
      <div className="min-w-40 flex-1">
        <CustomerLink id={debt.customerId} name={debt.customerName} />
        <p className="text-gray-600">
          <b className={cn("whitespace-nowrap", asked.late ? "text-red-700" : "text-orange-700")}>{money(asked.amount)}</b> ·{" "}
          {asked.late ? t("lateDays", { days: -days }) : days === 0 ? t("today") : t("inDays", { days })}
        </p>
        <RemindedLine reminded={debt.reminded} />
        {!debt.phone && <p className="text-xs text-gray-500">{t("noPhone")}</p>}
      </div>
      <div className="flex shrink-0 gap-2">
        <DebtContact debt={debt} />
        <Button size="icon" variant="secondary" onClick={onPay} title={debts("pay")} aria-label={debts("payLabel", { reference: debt.reference })}>
          <Wallet aria-hidden />
        </Button>
      </div>
    </li>
  );
}
