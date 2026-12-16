import { ArrowDownToLine, ArrowUpToLine, Clock, Wallet } from "lucide-react";
import { StatCard } from "@/components/data/StatCard";
import { Skeleton } from "@/components/ui/skeleton";
import { useFinanceStats } from "@/lib/api/queries";
import { formatMoney } from "@/lib/format";

/** The numbers on top of the finance page, added up by the API over every entry that counts. */
export function FinanceStats() {
  const { data } = useFinanceStats();

  return (
    <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 md:gap-6">
      <StatCard
        icon={<ArrowDownToLine aria-hidden />}
        label="إجمالي المقبوضات"
        value={data && formatMoney(data.income)}
        tone="bg-green-50 text-green-700"
      />
      <StatCard
        icon={<ArrowUpToLine aria-hidden />}
        label="إجمالي المدفوعات"
        value={data && formatMoney(data.expense)}
        tone="bg-red-50 text-red-600"
      />
      <StatCard
        icon={<Clock aria-hidden />}
        label={`قيد التحصيل${data?.pending.count ? ` (${data.pending.count})` : ""}`}
        value={data && formatMoney(data.pending.amount)}
        tone="bg-orange-50 text-orange-700"
      />
      <div className="relative overflow-hidden rounded-2xl bg-primary p-4 text-primary-foreground shadow-sm md:p-5">
        <Wallet aria-hidden className="absolute -bottom-4 left-2 size-24 opacity-10" />
        <p className="text-sm">الرصيد المتاح</p>
        {data ? <p className="text-2xl font-bold">{formatMoney(data.net)}</p> : <Skeleton className="h-8 w-28 bg-white/20" />}
        <dl className="relative mt-3 grid grid-cols-3 gap-2 border-t border-white/20 pt-2 text-xs">
          <Balance label="نقداً" value={data?.balances.cash} />
          <Balance label="البنك" value={data?.balances.bank} />
          <Balance label="بريدي موب" value={data?.balances.baridiMob} />
        </dl>
      </div>
    </div>
  );
}

function Balance({ label, value }: { label: string; value?: number }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd className="font-bold">{value === undefined ? "…" : formatMoney(value)}</dd>
    </div>
  );
}
