"use client";

import type { ReactNode } from "react";
import { useTranslations } from "use-intl";
import { AgencyLines, AgencyTerms } from "@/components/data/AgencyPrint";
import { PrintSheet } from "@/components/data/PrintSheet";
import { useAgencySettings } from "@/lib/api/queries";
import type { AgencySettings, Booking } from "@/lib/api/types";
import { businessToday, formatRib } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { remainingOf } from "./booking-utils";

/** Prints a booking's receipt, then calls `onDone`. */
export function BookingReceipt({ booking, onDone }: { booking: Booking; onDone: () => void }) {
  const { data: settings, isPending } = useAgencySettings();
  return (
    <PrintSheet title={booking.reference} ready={!isPending} onDone={onDone}>
      <Receipt booking={booking} settings={settings} />
    </PrintSheet>
  );
}

function Receipt({ booking, settings }: { booking: Booking; settings?: AgencySettings }) {
  const t = useTranslations("print.receipt");
  const labels = useTranslations("labels");
  const common = useTranslations("common");
  const money = useMoney();
  const due = booking.status === "cancelled" ? 0 : remainingOf(booking);
  return (
    <div style={{ padding: 40, color: "#1F2937", background: "white" }}>
      <div style={{ border: "2px dashed #DC2626", padding: 30, borderRadius: 15 }}>
        <div style={{ ...ROW, borderBottom: "2px solid #f3f4f6", paddingBottom: 20 }}>
          <div>
            <h1 style={{ color: "#DC2626", margin: 0, fontSize: 24 }}>{t("title")}</h1>
            <p style={{ margin: "5px 0 0", fontSize: 16, fontWeight: "bold" }}>{settings?.agencyName}</p>
            <AgencyLines settings={settings} />
          </div>
          <div style={{ textAlign: "end" }}>
            <p style={{ margin: 0, fontWeight: "bold" }}>{t("reference", { value: booking.reference })}</p>
            <p style={{ margin: "5px 0 0", fontSize: 13, color: "#6b7280" }}>{t("issued", { value: businessToday() })}</p>
            <p style={{ margin: "5px 0 0", fontSize: 13 }}>{t("status", { value: labels(`bookingStatus.${booking.status}`) })}</p>
          </div>
        </div>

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
            {booking.date && booking.returnDate
              ? t("dates", { from: booking.date, to: booking.returnDate })
              : (booking.date ?? booking.returnDate ?? "—")}
          </Item>
          <Item label={t("pnr")}>{booking.pnr ?? "—"}</Item>
        </div>

        <div style={{ ...ROW, background: "#fef2f2", padding: 15, borderRadius: 10 }}>
          <Item label={t("total")}>{money(booking.amount)}</Item>
          <Item label={t("paid")}>{money(booking.paidAmount)}</Item>
          {booking.status === "cancelled" ? (
            <Item label={t("remaining")}>—</Item>
          ) : (
            <Item label={labels(`bookingPaymentStatus.${booking.paymentStatus}`)}>
              {due > 0 ? t("due", { amount: money(due) }) : t("nothingDue")}
            </Item>
          )}
        </div>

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
