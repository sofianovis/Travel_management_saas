"use client";

import type { ReactNode } from "react";
import { useTranslations } from "use-intl";
import { AgencyTerms, AmountInWords, Letterhead, useLetterhead } from "@/components/data/AgencyPrint";
import { Day } from "@/components/data/Day";
import { PrintSheet } from "@/components/data/PrintSheet";
import type { AgencySettings, Booking } from "@/lib/api/types";
import { businessToday, dayFirst, formatRib, isolatedDay } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { remainingOf } from "./booking-utils";

/** Prints a booking's receipt, then calls `onDone`. */
export function BookingReceipt({ booking, onDone }: { booking: Booking; onDone: () => void }) {
  const { settings, logo, ready } = useLetterhead();
  return (
    <PrintSheet title={booking.reference} ready={ready} onDone={onDone}>
      <Receipt booking={booking} settings={settings} logo={logo} />
    </PrintSheet>
  );
}

function Receipt({ booking, settings, logo }: { booking: Booking; settings?: AgencySettings; logo: string | null }) {
  const t = useTranslations("print.receipt");
  const labels = useTranslations("labels");
  const common = useTranslations("common");
  const money = useMoney();
  const due = remainingOf(booking);
  const lastDay = booking.late?.since ?? booking.next?.dueOn;
  return (
    <div style={{ padding: 40, color: "#1F2937", background: "white" }}>
      <div style={{ border: "2px dashed #DC2626", padding: 30, borderRadius: 15 }}>
        <Letterhead settings={settings} logo={logo}>
          <h2 style={{ color: "#DC2626", margin: 0, fontSize: 20 }}>{t("title")}</h2>
          <p style={{ margin: "5px 0 0", fontWeight: "bold" }}>{t("reference", { value: booking.reference })}</p>
          <p style={{ margin: "5px 0 0", fontSize: 13, color: "#6b7280" }}>{t("issued", { value: isolatedDay(businessToday()) })}</p>
          <p style={{ margin: "5px 0 0", fontSize: 13 }}>{t("status", { value: labels(`bookingStatus.${booking.status}`) })}</p>
        </Letterhead>

        <div style={ROW}>
          <Item label={t("customer")}>{booking.customerName}</Item>
          <Item label={t("service")}>{labels(`bookingType.${booking.type}`)}</Item>
        </div>
        <div style={ROW}>
          <Item label={t("destination")}>{booking.destination ?? "—"}</Item>
          <Item label={t("provider")}>{booking.provider ?? "—"}</Item>
        </div>
        <div style={ROW}>
          <Item label={t("travel")}>
            {booking.date && booking.returnDate ? (
              t("dates", { from: isolatedDay(booking.date), to: isolatedDay(booking.returnDate) })
            ) : (
              <Day date={booking.date ?? booking.returnDate} />
            )}
          </Item>
          <Item label={t("pnr")}>{booking.pnr ?? "—"}</Item>
        </div>

        <div style={{ ...ROW, background: "#fef2f2", padding: 15, borderRadius: 10 }}>
          <Item label={t("total")}>{money(booking.amount)}</Item>
          <Item label={t("paid")}>{money(booking.paidAmount)}</Item>
          {booking.status === "cancelled" ? (
            <Item label={t(booking.refundDue > 0 ? "toGiveBack" : "remaining")}>{booking.refundDue > 0 ? money(booking.refundDue) : "—"}</Item>
          ) : (
            <Item label={labels(`bookingPaymentStatus.${booking.paymentStatus}`)}>
              {due > 0 ? t("due", { amount: money(due) }) : t("nothingDue")}
              {lastDay && (
                <div style={{ marginTop: 4, fontSize: 13 }}>
                  {t.rich(booking.late ? "lateSince" : "dueBy", {
                    date: dayFirst(lastDay),
                    day: (date) => <bdi style={{ whiteSpace: "nowrap" }}>{date}</bdi>,
                  })}
                </div>
              )}
            </Item>
          )}
        </div>
        <AmountInWords label={t("paidInWords")} amount={booking.paidAmount} />

        {due > 0 && settings?.rib && (
          <p style={{ margin: "0 0 20px", fontSize: 13 }}>
            {t.rich("transfer", {
              bank: settings.bankName ? `${settings.bankName}${common("comma")}` : "",
              rib: (number) => (
                <bdi dir="ltr" style={{ fontWeight: "bold" }}>
                  {number}
                </bdi>
              ),
              number: formatRib(settings.rib),
              reference: booking.reference,
            })}
          </p>
        )}
        <AgencyTerms settings={settings} />

        <p style={{ margin: "40px 0 0", textAlign: "center", fontSize: 12, color: "#9ca3af", borderTop: "1px solid #f3f4f6", paddingTop: 20 }}>
          {t("footer")}
        </p>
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
