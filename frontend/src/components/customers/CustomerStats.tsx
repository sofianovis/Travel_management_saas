"use client";

import type { ReactNode } from "react";
import { Briefcase, Crown, ShieldAlert, Users } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useCustomerStats } from "@/lib/api/queries";
import { cn } from "cn";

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

function StatCard({ icon, label, value, tone, warn = false }: { icon: ReactNode; label: string; value?: number; tone: string; warn?: boolean }) {
  return (
    <div className={cn("flex items-center gap-4 rounded-2xl border bg-card p-4 shadow-sm md:p-6", warn ? "border-red-100" : "border-gray-100")}>
      <div className={cn("rounded-xl p-3 md:p-4 [&_svg]:size-6", tone)}>{icon}</div>
      <div>
        <p className={cn("mb-1 text-sm", warn ? "font-medium text-red-500" : "text-muted-foreground")}>{label}</p>
        {value === undefined ? (
          <Skeleton className="h-8 w-12" />
        ) : (
          <p className={cn("text-2xl font-bold", warn ? "text-red-700" : "text-gray-900")}>{value}</p>
        )}
      </div>
    </div>
  );
}
