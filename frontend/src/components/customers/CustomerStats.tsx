"use client";

import { Briefcase, Crown, ShieldAlert, Users } from "lucide-react";
import { useTranslations } from "use-intl";
import { StatCard } from "@/components/data/StatCard";
import { useCustomerStats } from "@/lib/api/queries";

/** The four counts on top of the customers page, counted by the API. */
export function CustomerStats() {
  const t = useTranslations("customers.stats");
  const { data, isError } = useCustomerStats();

  return (
    <div className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-4 md:gap-6">
      <StatCard failed={isError} icon={<Users aria-hidden />} label={t("total")} value={data?.total} tone="bg-gray-50 text-gray-600" />
      <StatCard failed={isError} icon={<Crown aria-hidden />} label={t("vip")} value={data?.vip} tone="bg-amber-50 text-amber-600" />
      <StatCard failed={isError} icon={<Briefcase aria-hidden />} label={t("corporate")} value={data?.corporate} tone="bg-blue-50 text-blue-600" />
      <StatCard
        failed={isError}
        icon={<ShieldAlert aria-hidden />}
        label={t("expiring")}
        value={data?.passportsExpiring}
        tone="bg-red-50 text-red-600"
        warn
      />
    </div>
  );
}
