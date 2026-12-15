"use client";

import { CalendarCheck, Clock, FileText } from "lucide-react";
import { StatCard } from "@/components/data/StatCard";
import { useBookingStats } from "@/lib/api/queries";
import { formatMoney } from "@/lib/format";

/** The three numbers on top of the bookings page, counted by the API. */
export function BookingStats() {
  const { data } = useBookingStats();

  return (
    <div className="mb-8 grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-6">
      <StatCard icon={<CalendarCheck aria-hidden />} label="حجوزات سُجلت اليوم" value={data?.bookedToday} tone="bg-blue-50 text-blue-600" />
      <StatCard
        icon={<FileText aria-hidden />}
        label="مستحقات لم تُدفع بعد"
        value={data && formatMoney(data.outstanding)}
        tone="bg-red-50 text-red-600"
        warn
      />
      <StatCard icon={<Clock aria-hidden />} label="حجوزات قيد الانتظار" value={data?.pending} tone="bg-orange-50 text-orange-600" />
    </div>
  );
}
