import { ArrowDownToLine, ArrowUpToLine, Clock, Wallet } from "lucide-react";
import { useTranslations } from "use-intl";
import { StatCard } from "@/components/data/StatCard";
import { Skeleton } from "@/components/ui/skeleton";
import { useFinanceStats } from "@/lib/api/queries";
import { useMoney } from "@/lib/i18n/use-money";

/** The numbers on top of the finance page, added up by the API over every entry that counts. */
export function FinanceStats() {
  const t = useTranslations("finance.stats");
  const reading = useTranslations("common.reading");
  const money = useMoney();
  const { data, isError } = useFinanceStats();

  return (
    <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 md:gap-6">
      <StatCard
        failed={isError}
        icon={<ArrowDownToLine aria-hidden />}
        label={t("income")}
        value={data && money(data.income)}
        tone="bg-green-50 text-green-700"
      />
      <StatCard
        failed={isError}
        icon={<ArrowUpToLine aria-hidden />}
        label={t("expense")}
        value={data && money(data.expense)}
        tone="bg-red-50 text-red-600"
      />
      <StatCard
        failed={isError}
        icon={<Clock aria-hidden />}
        label={data?.pending.count ? t("pendingCount", { count: data.pending.count }) : t("pending")}
        value={data && money(data.pending.amount)}
        tone="bg-orange-50 text-orange-700"
      />
      <div className="relative overflow-hidden rounded-2xl bg-primary p-4 text-primary-foreground shadow-sm md:p-5">
        <Wallet aria-hidden className="absolute end-2 -bottom-4 size-24 opacity-10" />
        <p className="text-sm">{t("net")}</p>
        {data ? (
          <p className="text-2xl font-bold">{money(data.net)}</p>
        ) : isError ? (
          <p className="text-sm">{reading("noNumber")}</p>
        ) : (
          <Skeleton className="h-8 w-28 bg-white/20" />
        )}
        <dl className="relative mt-3 grid grid-cols-3 gap-2 border-t border-white/20 pt-2 text-xs">
          <Balance label={t("cash")} value={data?.balances.cash} />
          <Balance label={t("bank")} value={data?.balances.bank} />
          <Balance label={t("baridiMob")} value={data?.balances.baridiMob} />
        </dl>
      </div>
    </div>
  );
}

function Balance({ label, value }: { label: string; value?: number }) {
  const money = useMoney();
  return (
    <div>
      <dt>{label}</dt>
      <dd className="font-bold">{value === undefined ? "…" : money(value)}</dd>
    </div>
  );
}
