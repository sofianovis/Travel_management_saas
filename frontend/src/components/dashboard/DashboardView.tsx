"use client";

import { useState } from "react";
import Link from "next/link";
import { Calendar, Clock, CreditCard, Plane, Plus, Star, TrendingUp, Users } from "lucide-react";
import { ChoiceButtons } from "@/components/data/ChoiceButtons";
import { StatCard } from "@/components/data/StatCard";
import { Button } from "@/components/ui/button";
import { useAgencySettings, useCustomerSummary, useDebts, useFinanceOverview, useUmrahBookings, useUmrahSummary } from "@/lib/api/queries";
import type { FinanceOverview, OverviewPeriod, UmrahPackageSummary } from "@/lib/api/types";
import { businessToday, formatMoney } from "@/lib/format";
import { TRANSACTION_CATEGORY_LABELS, TRANSACTION_STATUS_LABELS } from "@/lib/labels";
import { cn } from "cn";
import { debtsByCustomer, Panel, PanelStatus, PERIOD_OPTIONS, periodFilter, type CustomerDebt } from "./dashboard-utils";
import { MonthlyTarget } from "./MonthlyTarget";
import { QuickTasks } from "./QuickTasks";
import { RevenueChart } from "./RevenueChart";

/** Used until the agency sets its own in the settings. */
const DEFAULT_MONTHLY_TARGET = 5_000_000;

/** The home page: money, debts, customers and departures at a glance. */
export function DashboardView() {
  const [period, setPeriod] = useState<OverviewPeriod>("all");
  // Money is added up by the API: refunds are taken off, and cheques count once cleared.
  const { data: money, isError: moneyFailed } = useFinanceOverview(period);
  const debts = useDebts();
  // Shared cached lists (the same ones the other pages and the search use).
  const { data: customers } = useCustomerSummary();
  const { data: umrahBookings } = useUmrahBookings();
  const packages = useUmrahSummary();
  const { data: settings } = useAgencySettings();

  const inPeriod = periodFilter(period);
  const periodLabel = PERIOD_OPTIONS.find((p) => p.value === period)?.label;
  // Pilgrims booked in the period, whenever they travel.
  const pilgrims = umrahBookings?.filter((b) => inPeriod(b.createdAt)).reduce((sum, b) => sum + b.pilgrims.length, 0);

  const customerDebts = debts.data && debtsByCustomer(debts.data);
  const totalDebt = customerDebts && customerDebts.reduce((sum, c) => sum + Math.round(c.debt * 100), 0) / 100;

  const today = businessToday();
  const departures = packages.data
    ?.filter((p) => p.departure !== null && p.departure >= today && p.status !== "draft")
    .sort((a, b) => (a.departure ?? "").localeCompare(b.departure ?? ""))
    .slice(0, 3);

  return (
    <div>
      <div className="mb-6 flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">لوحة التحكم</h1>
          <p className="mt-1 text-sm text-muted-foreground">نظرة عامة على أداء وكالتك.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <ChoiceButtons label="الفترة" options={PERIOD_OPTIONS} value={period} onChange={setPeriod} />
          <Button asChild variant="outline" className="bg-card">
            <Link href="/customers">
              <Users aria-hidden /> العملاء
            </Link>
          </Button>
          <Button asChild>
            <Link href="/finance?open=create">
              <Plus aria-hidden /> دفعة مالية
            </Link>
          </Button>
        </div>
      </div>

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={<TrendingUp aria-hidden />}
          tone="bg-green-50 text-green-700"
          label={`المقبوضات (${periodLabel})`}
          value={money && formatMoney(money.collected)}
        />
        <StatCard
          icon={<CreditCard aria-hidden />}
          tone="bg-red-50 text-red-700"
          label="الديون المستحقة (الكل)"
          value={totalDebt === undefined ? undefined : formatMoney(totalDebt)}
        />
        <StatCard
          icon={<Users aria-hidden />}
          tone="bg-blue-50 text-blue-700"
          label={`العملاء (${periodLabel})`}
          value={customers?.filter((c) => inPeriod(c.joined)).length}
        />
        <StatCard icon={<Plane aria-hidden />} tone="bg-purple-50 text-purple-700" label={`المعتمرون (${periodLabel})`} value={pilgrims} />
      </div>

      <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <RevenueChart days={money?.days} isError={moneyFailed} />
        <MonthlyTarget collected={money?.collectedThisMonth ?? 0} target={settings?.monthlyTarget || DEFAULT_MONTHLY_TARGET} />
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
        <QuickTasks />
        <Departures packages={departures} isError={packages.isError} />
        <TopDebts debts={customerDebts} isError={debts.isError} />
        <RecentEntries entries={money?.recent} isError={moneyFailed} />
        <TopCustomers customers={money?.topCustomers} isError={moneyFailed} />
      </div>
    </div>
  );
}

function Departures({ packages, isError }: { packages?: UmrahPackageSummary[]; isError: boolean }) {
  return (
    <Panel title="الرحلات القادمة" icon={Calendar} tone="text-purple-700">
      <PanelStatus query={{ data: packages, isError }} empty="لا توجد رحلات مبرمجة قريباً." />
      <ul className="space-y-3">
        {packages?.map((p) => (
          <li key={p.id}>
            <Link
              href={`/hajj-umrah/${p.id}`}
              className="block rounded-xl border border-gray-100 p-3 hover:bg-gray-50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span className="block font-bold text-gray-900">{p.name}</span>
              <span className="mt-1 flex justify-between gap-2 text-sm text-gray-600">
                <bdi>{p.departure}</bdi>
                <span>
                  {p.booked} من {p.capacity} مقعد
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

const MORE_LINK = "mt-auto block pt-4 text-center text-sm font-bold text-primary hover:underline";

function TopDebts({ debts, isError }: { debts?: CustomerDebt[]; isError: boolean }) {
  return (
    <Panel title="أبرز الديون المستحقة" icon={CreditCard}>
      <PanelStatus query={{ data: debts, isError }} empty="لا توجد ديون مستحقة." />
      <ul className="divide-y divide-gray-100">
        {debts?.slice(0, 4).map((c) => (
          <PersonRow key={c.key} name={c.name} phone={c.phone} amount={c.debt} tone="text-red-700" />
        ))}
      </ul>
      <Link href="/finance?open=debts" className={MORE_LINK}>
        متابعة الديون
      </Link>
    </Panel>
  );
}

function TopCustomers({ customers, isError }: { customers?: FinanceOverview["topCustomers"]; isError: boolean }) {
  return (
    <Panel title="أكثر العملاء دفعاً" icon={Star} tone="text-yellow-600">
      <PanelStatus query={{ data: customers, isError }} empty="لا توجد مدفوعات بعد." />
      <ol className="divide-y divide-gray-100">
        {customers?.map((c) => (
          <PersonRow key={c.id} name={c.name} phone={c.phone} amount={c.paid} tone="text-green-700" />
        ))}
      </ol>
    </Panel>
  );
}

function PersonRow({ name, phone, amount, tone }: { name: string; phone: string | null; amount: number; tone: string }) {
  return (
    <li className="flex items-center justify-between gap-3 py-3 text-sm">
      <div className="min-w-0">
        <p className="font-bold text-gray-900">{name}</p>
        <p className="text-xs text-gray-500">{phone ? <bdi dir="ltr">{phone}</bdi> : "بدون هاتف"}</p>
      </div>
      <p className={cn("shrink-0 font-bold", tone)}>{formatMoney(amount)}</p>
    </li>
  );
}

function RecentEntries({ entries, isError }: { entries?: FinanceOverview["recent"]; isError: boolean }) {
  return (
    <Panel title="آخر الحركات المالية" icon={Clock} tone="text-blue-600">
      <PanelStatus query={{ data: entries, isError }} empty="لا توجد حركات مسجلة بعد." />
      <ul className="divide-y divide-gray-100">
        {entries?.map((entry) => (
          <li key={entry.id} className="py-3 text-sm">
            <p className="flex justify-between gap-3 font-bold text-gray-900">
              {entry.type === "income" ? "استلام دفعة" : "تسجيل مصروف"}
              <span className={cn("shrink-0", entry.type === "income" ? "text-green-700" : "text-red-700")}>{formatMoney(entry.amount)}</span>
            </p>
            <p className="mt-0.5 text-gray-600">
              {entry.notes || TRANSACTION_CATEGORY_LABELS[entry.category]}
              {/* A pending, bounced or voided entry is not money received. */}
              {entry.status !== "confirmed" && <span className="font-bold text-orange-700"> ({TRANSACTION_STATUS_LABELS[entry.status]})</span>}
            </p>
            <p className="mt-0.5 text-xs text-gray-500">
              <bdi>{entry.date}</bdi> · <bdi>{entry.reference}</bdi>
            </p>
          </li>
        ))}
      </ul>
      <Link href="/finance" className={MORE_LINK}>
        كل الحركات المالية
      </Link>
    </Panel>
  );
}
