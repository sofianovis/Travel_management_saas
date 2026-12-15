"use client";

import { useEffect, useEffectEvent, type ReactNode } from "react";
import { useAgencySettings } from "@/lib/api/queries";
import type { Booking } from "@/lib/api/types";
import { businessToday, formatMoney } from "@/lib/format";
import { BOOKING_PAYMENT_STATUS_LABELS, BOOKING_STATUS_LABELS, BOOKING_TYPE_LABELS } from "@/lib/labels";
import { generatePDF } from "@/lib/pdfGenerator";
import { remainingOf } from "./booking-utils";

const ELEMENT_ID = "booking-receipt";

/**
 * Prints a booking's receipt: renders it off screen, hands it to the print
 * window, then calls `onDone`. Styles are inline because only the HTML is
 * copied to that window.
 */
export function BookingReceipt({ booking, onDone }: { booking: Booking; onDone: () => void }) {
  const { data: settings, isPending } = useAgencySettings();

  const print = useEffectEvent(async () => {
    await generatePDF(ELEMENT_ID, booking.reference);
    onDone();
  });
  // Waits for the agency's details, so the receipt never prints without its name.
  useEffect(() => {
    if (isPending) return;
    // A timer, so React's double effect run in development prints once.
    const timer = setTimeout(() => void print(), 0);
    return () => clearTimeout(timer);
  }, [isPending]);

  const due = remainingOf(booking);
  return (
    <div id={ELEMENT_ID} aria-hidden className="pointer-events-none fixed top-0 left-0 -z-50 w-[800px] opacity-0" dir="rtl">
      <div style={{ padding: 40, color: "#1F2937", background: "white" }}>
        <div style={{ border: "2px dashed #DC2626", padding: 30, borderRadius: 15 }}>
          <div style={{ ...ROW, borderBottom: "2px solid #f3f4f6", paddingBottom: 20 }}>
            <div>
              <h1 style={{ color: "#DC2626", margin: 0, fontSize: 24 }}>إيصال حجز خدمات سياحية</h1>
              <p style={{ margin: "5px 0 0", fontSize: 16, fontWeight: "bold" }}>{settings?.agencyName}</p>
              <p style={{ margin: "2px 0 0", color: "#6b7280", fontSize: 13 }}>{[settings?.address, settings?.phone].filter(Boolean).join(" · ")}</p>
            </div>
            <div style={{ textAlign: "left" }}>
              <p style={{ margin: 0, fontWeight: "bold" }}>رقم الحجز: {booking.reference}</p>
              <p style={{ margin: "5px 0 0", fontSize: 13, color: "#6b7280" }}>تاريخ الإصدار: {businessToday()}</p>
              <p style={{ margin: "5px 0 0", fontSize: 13 }}>الحالة: {BOOKING_STATUS_LABELS[booking.status]}</p>
            </div>
          </div>

          <div style={ROW}>
            <Item label="اسم العميل">{booking.customerName}</Item>
            <Item label="الخدمة">{BOOKING_TYPE_LABELS[booking.type]}</Item>
          </div>
          <div style={ROW}>
            <Item label="الوجهة">{booking.destination ?? "—"}</Item>
            <Item label="المزود">{booking.provider ?? "—"}</Item>
          </div>
          <div style={ROW}>
            <Item label="تاريخ السفر">{[booking.date, booking.returnDate].filter(Boolean).join(" ← ") || "—"}</Item>
            <Item label="رمز الحجز (PNR)">{booking.pnr ?? "—"}</Item>
          </div>

          <div style={{ ...ROW, background: "#fef2f2", padding: 15, borderRadius: 10 }}>
            <Item label="المبلغ الإجمالي">{formatMoney(booking.amount)}</Item>
            <Item label="المدفوع">{formatMoney(booking.paidAmount)}</Item>
            {booking.status === "cancelled" ? (
              <Item label="المتبقي">—</Item>
            ) : (
              <Item label={BOOKING_PAYMENT_STATUS_LABELS[booking.paymentStatus]}>{due > 0 ? `المتبقي: ${formatMoney(due)}` : "لا شيء متبقٍ"}</Item>
            )}
          </div>

          <p style={{ margin: "40px 0 0", textAlign: "center", fontSize: 12, color: "#9ca3af", borderTop: "1px solid #f3f4f6", paddingTop: 20 }}>
            إيصال إلكتروني لا يحتاج إلى توقيع.
          </p>
        </div>
      </div>
    </div>
  );
}

const ROW = { display: "flex", justifyContent: "space-between", gap: 20, marginBottom: 20 } as const;

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div style={{ flex: 1 }}>
      <div style={{ fontSize: 12, color: "#6b7280", marginBottom: 5 }}>{label}</div>
      <div style={{ fontSize: 16, fontWeight: "bold" }}>{children}</div>
    </div>
  );
}
