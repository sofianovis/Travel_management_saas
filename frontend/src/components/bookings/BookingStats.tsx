"use client";

import { CalendarCheck, Clock, FileText } from "lucide-react";
import { useTranslations } from "use-intl";
import { StatCard, StatGrid } from "@/components/data/StatCard";
import { StatStrip } from "@/components/data/StatStrip";
import { LateNote } from "@/components/payments/LateNote";
import { useBookingStats } from "@/lib/api/queries";
import { useMoney } from "@/lib/i18n/use-money";

/** The three numbers on top of the bookings page, counted by the API. */
export function BookingStats() {
  const t = useTranslations("bookings.stats");
  const money = useMoney();
  const { data, isError } = useBookingStats();

  return (
    <>
      <StatStrip
        failed={isError}
        numbers={[
          { label: t("outstandingShort"), value: data && money(data.outstanding), note: <LateNote amount={data?.late} /> },
          { label: t("pendingShort"), value: data?.pending },
          { label: t("todayShort"), value: data?.bookedToday },
        ]}
      />
      <StatGrid columns={3} className="max-md:hidden">
        <StatCard
          failed={isError}
          icon={<CalendarCheck aria-hidden />}
          label={t("today")}
          value={data?.bookedToday}
          tone="bg-blue-50 text-blue-600"
        />
        <StatCard
          failed={isError}
          icon={<FileText aria-hidden />}
          label={t("outstanding")}
          value={data && money(data.outstanding)}
          note={<LateNote amount={data?.late} />}
          tone="bg-gray-100 text-gray-700"
        />
        <StatCard failed={isError} icon={<Clock aria-hidden />} label={t("pending")} value={data?.pending} tone="bg-orange-50 text-orange-700" />
      </StatGrid>
    </>
  );
}
