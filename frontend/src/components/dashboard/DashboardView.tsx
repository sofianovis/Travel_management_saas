"use client";

import { useState } from "react";
import Link from "next/link";
import { Calendar, Clock, CreditCard, Plane, Plus, Star, TrendingUp, Users } from "lucide-react";
import { useTranslations } from "use-intl";
import { BranchShown } from "@/components/data/BranchShown";
import { ChoiceButtons } from "@/components/data/ChoiceButtons";
import { Day } from "@/components/data/Day";
import { StatCard, StatGrid } from "@/components/data/StatCard";
import { LateNote } from "@/components/payments/LateNote";
import { useCan, useSessionUser } from "@/components/shell/SessionContext";
import { useSelectedBranch, useShownBranch } from "@/components/shell/use-shown-branch";
import { Button } from "@/components/ui/button";
import {
  isAgencyAdmin,
  useAgencySettings,
  useCustomerSummary,
  useDebts,
  useFinanceOverview,
  useUmrahBookings,
  useUmrahSummary,
} from "@/lib/api/queries";
import type { FinanceOverview, OverviewPeriod, UmrahPackageSummary } from "@/lib/api/types";
import { businessToday } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { expiryNotices } from "@/lib/licence";
import { useNotes } from "@/lib/notes";
import { cn } from "cn";
import { DuePayments } from "./DuePayments";
import { ExpiryNotices } from "./ExpiryNotices";
import { debtsByCustomer, Panel, PanelStatus, PERIODS, periodFilter, type CustomerDebt } from "./dashboard-utils";
import { MonthlyTarget } from "./MonthlyTarget";
import { QuickTasks } from "./QuickTasks";
import { RevenueChart } from "./RevenueChart";

/** The home page: money, debts, customers and departures at a glance. */
export function DashboardView() {
  const t = useTranslations();
  const amount = useMoney();
  const [period, setPeriod] = useState<OverviewPeriod>("all");
  // Without the right, the API adds up only the person's own entries.
  const ownMoney = !useCan()("journal.all");
  // Money is added up by the API: refunds are taken off, and cheques count once cleared.
  const { data: money, isError: moneyFailed } = useFinanceOverview(period);
  const debts = useDebts();
  // Shared cached lists (the same ones the other pages and the search use).
  const { data: customers, isError: customersFailed } = useCustomerSummary();
  const { data: umrahBookings, isError: umrahFailed } = useUmrahBookings();
  const packages = useUmrahSummary();
  const { data: settings, isError: settingsFailed } = useAgencySettings();
  const admin = isAgencyAdmin(useSessionUser());

  // The target is the whole agency's: against one branch's money, or one person's, it would mean nothing.
  // Null: an agency with one branch, which is the same thing.
  const shownBranch = useShownBranch();
  const selectedBranch = useSelectedBranch();
  const wholeAgency = admin && (selectedBranch === "" || shownBranch === null);
  const showTarget = wholeAgency && settings?.monthlyTarget !== 0;

  const inPeriod = periodFilter(period);
  const periodName = { period: t(`dashboard.periods.${period}`) };
  // Pilgrims booked in the period, whenever they travel.
  const pilgrims = umrahBookings?.filter((b) => inPeriod(b.createdAt)).reduce((sum, b) => sum + b.pilgrims.length, 0);

  const customerDebts = debts.data && debtsByCustomer(debts.data);
  const totalDebt = customerDebts && customerDebts.reduce((sum, c) => sum + Math.round(c.debt * 100), 0) / 100;
  const lateDebt = customerDebts && customerDebts.reduce((sum, c) => sum + Math.round(c.late * 100), 0) / 100;

  const today = businessToday();
  const departures = packages.data
    ?.filter((p) => p.departure !== null && p.departure >= today && p.status !== "draft")
    .sort((a, b) => (a.departure ?? "").localeCompare(b.departure ?? ""))
    .slice(0, 3);
  // Only admins renew them and change the dates.
  const notices = admin ? expiryNotices(settings, today) : [];

  return (
    <div>
      <div className="mb-6 flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{t("shell.nav.dashboard")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("dashboard.subtitle")}</p>
          <BranchShown shared="customers" />
          {ownMoney && <p className="mt-2 rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-800">{t("dashboard.ownMoney")}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <ChoiceButtons
            label={t("dashboard.period")}
            options={PERIODS.map((value) => ({ value, label: t(`dashboard.periods.${value}`) }))}
            value={period}
            onChange={setPeriod}
          />
          <Button asChild variant="outline" className="bg-card">
            <Link href="/customers">
              <Users aria-hidden /> {t("shell.nav.customers")}
            </Link>
          </Button>
          <Button asChild>
            <Link href="/finance?open=create">
              <Plus aria-hidden /> {t("dashboard.newPayment")}
            </Link>
          </Button>
        </div>
      </div>

      <ExpiryNotices notices={notices} />

      <StatGrid columns={4} className="mb-6">
        <StatCard
          icon={<TrendingUp aria-hidden />}
          tone="bg-green-50 text-green-700"
          failed={moneyFailed}
          label={t("dashboard.collected", periodName)}
          value={money && amount(money.collected)}
        />
        <StatCard
          icon={<CreditCard aria-hidden />}
          tone="bg-gray-100 text-gray-700"
          failed={debts.isError}
          label={t("dashboard.debts")}
          value={totalDebt === undefined ? undefined : amount(totalDebt)}
          note={<LateNote amount={lateDebt} />}
        />
        <StatCard
          icon={<Users aria-hidden />}
          tone="bg-blue-50 text-blue-700"
          failed={customersFailed}
          label={t("dashboard.customers", periodName)}
          value={customers?.filter((c) => inPeriod(c.joined)).length}
        />
        <StatCard
          failed={umrahFailed}
          icon={<Plane aria-hidden />}
          tone="bg-purple-50 text-purple-700"
          label={t("dashboard.pilgrims", periodName)}
          value={pilgrims}
        />
      </StatGrid>

      <div className="@container/page">
        <div className="mb-6 grid grid-cols-1 gap-6 @2xl/page:grid-cols-3">
          <RevenueChart days={money?.days} isError={moneyFailed} alone={!showTarget} />
          {showTarget && (
            <MonthlyTarget collected={money?.collectedThisMonth} target={settings?.monthlyTarget} failed={moneyFailed || settingsFailed} />
          )}
        </div>

        <div className="grid grid-cols-1 gap-6 @xl/page:grid-cols-2 @5xl/page:grid-cols-3">
          <DuePayments />
          <QuickTasks />
          <Departures packages={departures} isError={packages.isError} />
          <TopDebts debts={customerDebts} isError={debts.isError} />
          <RecentEntries entries={money?.recent} isError={moneyFailed} />
          <TopCustomers customers={money?.topCustomers} isError={moneyFailed} />
        </div>
      </div>
    </div>
  );
}

function Departures({ packages, isError }: { packages?: UmrahPackageSummary[]; isError: boolean }) {
  const t = useTranslations("dashboard.departures");
  return (
    <Panel title={t("title")} icon={Calendar} tone="text-purple-700">
      <PanelStatus query={{ data: packages, isError }} empty={t("empty")} />
      <ul className="space-y-3">
        {packages?.map((p) => (
          <li key={p.id}>
            <Link
              href={`/hajj-umrah/${p.id}`}
              className="block rounded-xl border border-gray-100 p-3 hover:bg-gray-50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span className="block font-bold text-gray-900">{p.name}</span>
              <span className="mt-1 flex justify-between gap-2 text-sm text-gray-600">
                <Day date={p.departure} />
                <span>{t("seats", { booked: p.booked, capacity: p.capacity })}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

const MORE_LINK = "mt-auto block pt-4 text-center text-sm font-bold text-blue-700 hover:underline";

function TopDebts({ debts, isError }: { debts?: CustomerDebt[]; isError: boolean }) {
  const t = useTranslations("dashboard.topDebts");
  return (
    <Panel title={t("title")} icon={CreditCard}>
      <PanelStatus query={{ data: debts, isError }} empty={t("empty")} />
      <ul className="divide-y divide-gray-100">
        {debts?.slice(0, 4).map((c) => (
          <PersonRow key={c.key} name={c.name} phone={c.phone} amount={c.debt} late={c.late} tone="text-gray-900" />
        ))}
      </ul>
      <Link href="/finance?open=debts" className={MORE_LINK}>
        {t("more")}
      </Link>
    </Panel>
  );
}

function TopCustomers({ customers, isError }: { customers?: FinanceOverview["topCustomers"]; isError: boolean }) {
  const t = useTranslations("dashboard.topCustomers");
  return (
    <Panel title={t("title")} icon={Star} tone="text-yellow-600">
      <PanelStatus query={{ data: customers, isError }} empty={t("empty")} />
      <ol className="divide-y divide-gray-100">
        {customers?.map((c) => (
          <PersonRow key={c.id} name={c.name} phone={c.phone} amount={c.paid} tone="text-green-700" />
        ))}
      </ol>
    </Panel>
  );
}

function PersonRow({ name, phone, amount, late = 0, tone }: { name: string; phone: string | null; amount: number; late?: number; tone: string }) {
  const t = useTranslations("common");
  const money = useMoney();
  return (
    <li className="flex items-center justify-between gap-3 py-3 text-sm">
      <div className="min-w-0">
        <p className="font-bold text-gray-900">{name}</p>
        <p className="text-xs text-gray-500">{phone ? <bdi dir="ltr">{phone}</bdi> : t("noPhone")}</p>
      </div>
      <div className="shrink-0 text-end">
        <p className={cn("font-bold", tone)}>{money(amount)}</p>
        {late > 0 && (
          <p className="text-xs">
            <LateNote amount={late} />
          </p>
        )}
      </div>
    </li>
  );
}

function RecentEntries({ entries, isError }: { entries?: FinanceOverview["recent"]; isError: boolean }) {
  const t = useTranslations("dashboard.recent");
  const labels = useTranslations("labels");
  const notes = useNotes();
  const money = useMoney();
  return (
    <Panel title={t("title")} icon={Clock} tone="text-blue-600">
      <PanelStatus query={{ data: entries, isError }} empty={t("empty")} />
      <ul className="divide-y divide-gray-100">
        {entries?.map((entry) => (
          <li key={entry.id} className="py-3 text-sm">
            <p className="flex justify-between gap-3 font-bold text-gray-900">
              {/* Money given back is not one of the agency's own expenses. */}
              {entry.category === "refunds" ? labels("transactionCategory.refunds") : t(entry.type)}
              <span className={cn("shrink-0", entry.type === "income" && "text-green-700")}>
                {entry.type === "expense" && "−"}
                {money(entry.amount)}
              </span>
            </p>
            <p className="mt-0.5 text-gray-600">
              {notes(entry) || labels(`transactionCategory.${entry.category}`)}
              {/* A pending, bounced or voided entry is not money received. */}
              {entry.status !== "confirmed" && <span className="font-bold text-orange-700"> ({labels(`transactionStatus.${entry.status}`)})</span>}
            </p>
            <p className="mt-0.5 text-xs text-gray-500">
              <Day date={entry.date} /> · <bdi>{entry.reference}</bdi>
            </p>
          </li>
        ))}
      </ul>
      <Link href="/finance" className={MORE_LINK}>
        {t("more")}
      </Link>
    </Panel>
  );
}
