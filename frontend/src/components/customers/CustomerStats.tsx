"use client";

import Link from "next/link";
import { Briefcase, Crown, ShieldAlert, Users } from "lucide-react";
import { useTranslations } from "use-intl";
import { StatCard, StatGrid } from "@/components/data/StatCard";
import { StatStrip } from "@/components/data/StatStrip";
import { useCustomerStats } from "@/lib/api/queries";

/** The four counts on top of the customers page, counted by the API. */
export function CustomerStats() {
  const t = useTranslations("customers.stats");
  const { data, isError } = useCustomerStats();

  return (
    <>
      <StatStrip
        failed={isError}
        numbers={[
          { label: t("totalShort"), value: data?.total },
          { label: t("vipShort"), value: data?.vip },
          { label: t("corporateShort"), value: data?.corporate },
          {
            label: t("expiringShort"),
            value: data?.passportsExpiring ? (
              <Link
                href="/customers?passport=ending"
                aria-label={`${t("showExpiring")} (${data.passportsExpiring})`}
                className="text-blue-700 underline"
              >
                {data.passportsExpiring}
              </Link>
            ) : (
              data?.passportsExpiring
            ),
          },
        ]}
      />
      <StatGrid columns="counts" className="max-md:hidden">
        <StatCard failed={isError} icon={<Users aria-hidden />} label={t("total")} value={data?.total} tone="bg-gray-50 text-gray-600" />
        <StatCard failed={isError} icon={<Crown aria-hidden />} label={t("vip")} value={data?.vip} tone="bg-amber-50 text-amber-600" />
        <StatCard failed={isError} icon={<Briefcase aria-hidden />} label={t("corporate")} value={data?.corporate} tone="bg-blue-50 text-blue-600" />
        <StatCard
          failed={isError}
          icon={<ShieldAlert aria-hidden />}
          label={t("expiring")}
          value={data?.passportsExpiring}
          tone="bg-orange-50 text-orange-700"
          note={
            !!data?.passportsExpiring && (
              <Link href="/customers?passport=ending" className="font-bold text-blue-700 hover:underline">
                {t("showExpiring")}
              </Link>
            )
          }
        />
      </StatGrid>
    </>
  );
}
