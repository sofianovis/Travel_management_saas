"use client";

import { CalendarCheck, Clock, FileText } from "lucide-react";
import { useTranslations } from "use-intl";
import { StatCard } from "@/components/data/StatCard";
import { useBookingStats } from "@/lib/api/queries";
import { useMoney } from "@/lib/i18n/use-money";

/** The three numbers on top of the bookings page, counted by the API. */
export function BookingStats() {
  const t = useTranslations("bookings.stats");
  const money = useMoney();
  const { data, isError } = useBookingStats();

  return (
    <div className="mb-8 grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-6">
      <StatCard failed={isError} icon={<CalendarCheck aria-hidden />} label={t("today")} value={data?.bookedToday} tone="bg-blue-50 text-blue-600" />
      <StatCard
        failed={isError}
        icon={<FileText aria-hidden />}
        label={t("outstanding")}
        value={data && money(data.outstanding)}
        tone="bg-red-50 text-red-600"
        warn
      />
      <StatCard failed={isError} icon={<Clock aria-hidden />} label={t("pending")} value={data?.pending} tone="bg-orange-50 text-orange-700" />
    </div>
  );
}
