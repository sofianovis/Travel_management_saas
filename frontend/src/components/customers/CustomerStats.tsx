"use client";

import { Briefcase, Crown, ShieldAlert, Users } from "lucide-react";
import { StatCard } from "@/components/data/StatCard";
import { useCustomerStats } from "@/lib/api/queries";

/** The four counts on top of the customers page, counted by the API. */
export function CustomerStats() {
  const { data } = useCustomerStats();

  return (
    <div className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-4 md:gap-6">
      <StatCard icon={<Users aria-hidden />} label="إجمالي العملاء" value={data?.total} tone="bg-gray-50 text-gray-600" />
      <StatCard icon={<Crown aria-hidden />} label="عملاء مميزون (VIP)" value={data?.vip} tone="bg-amber-50 text-amber-600" />
      <StatCard icon={<Briefcase aria-hidden />} label="شركات (B2B)" value={data?.corporate} tone="bg-blue-50 text-blue-600" />
      <StatCard
        icon={<ShieldAlert aria-hidden />}
        label="جوازات تنتهي خلال 6 أشهر"
        value={data?.passportsExpiring}
        tone="bg-red-50 text-red-600"
        warn
      />
    </div>
  );
}
