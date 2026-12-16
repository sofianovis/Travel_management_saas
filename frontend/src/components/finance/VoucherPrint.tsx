"use client";

import type { ReactNode } from "react";
import { PrintSheet } from "@/components/data/PrintSheet";
import { useAgencySettings } from "@/lib/api/queries";
import type { LedgerEntry } from "@/lib/api/types";
import { businessToday, formatMoney } from "@/lib/format";
import { PAYMENT_METHOD_LABELS, TRANSACTION_CATEGORY_LABELS } from "@/lib/labels";
import { partyOf } from "./finance-utils";

/** Style of a cell in the printed tables. */
export const CELL = { padding: "10px 8px", borderBottom: "1px solid #e5e7eb", textAlign: "right" } as const;

/** A printed page with the agency's name and contacts on top. Inline styles: only the HTML reaches the print window. */
export function FinanceSheet({
  title,
  subtitle,
  fileName,
  onDone,
  children,
}: {
  title: string;
  subtitle: string;
  fileName: string;
  onDone: () => void;
  children: ReactNode;
}) {
  const { data: settings, isPending } = useAgencySettings();
  return (
    <PrintSheet title={fileName} ready={!isPending} onDone={onDone}>
      <div style={{ padding: 40, color: "#1F2937", background: "white" }}>
        <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "2px solid #1F2937", paddingBottom: 20, marginBottom: 24 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 22 }}>{settings?.agencyName}</h1>
            <p style={{ margin: "4px 0 0", fontSize: 13, color: "#6b7280" }}>{[settings?.address, settings?.phone].filter(Boolean).join(" · ")}</p>
          </div>
          <div style={{ textAlign: "left" }}>
            <h2 style={{ margin: 0, fontSize: 18 }}>{title}</h2>
            <p style={{ margin: "4px 0 0", fontWeight: "bold" }}>{subtitle}</p>
          </div>
        </div>
        {children}
      </div>
    </PrintSheet>
  );
}

/** Prints a receipt (money in) or a payment voucher (money out), then calls `onDone`. */
export function VoucherPrint({ entry, onDone }: { entry: LedgerEntry; onDone: () => void }) {
  const income = entry.type === "income";
  const rows: Array<[string, string | null]> = [
    [income ? "استلمنا من" : "دفعنا إلى", partyOf(entry)],
    ["المبلغ", formatMoney(entry.amount)],
    ["عن", TRANSACTION_CATEGORY_LABELS[entry.category]],
    ["البيان", entry.notes],
    ["طريقة الدفع", PAYMENT_METHOD_LABELS[entry.method]],
    ["المرجع", entry.ref],
    ["سجلها", entry.createdBy?.name ?? null],
  ];

  return (
    <FinanceSheet
      title={income ? "وصل استلام" : "سند صرف"}
      subtitle={`${entry.reference} · ${entry.date}`}
      fileName={entry.reference}
      onDone={onDone}
    >
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 15 }}>
        <tbody>
          {rows
            .filter(([, value]) => value)
            .map(([label, value]) => (
              <tr key={label}>
                <td style={{ ...CELL, width: "25%", color: "#6b7280" }}>{label}</td>
                <td style={{ ...CELL, fontWeight: "bold" }}>{value}</td>
              </tr>
            ))}
        </tbody>
      </table>
      {entry.status === "pending" && (
        <p style={{ marginTop: 20, padding: 12, border: "1px solid #fdba74", borderRadius: 8, fontSize: 13 }}>
          هذا الوصل مشروط بتحصيل المبلغ من البنك.
        </p>
      )}
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 70, padding: "0 40px", fontWeight: "bold" }}>
        <p>{income ? "توقيع العميل" : "توقيع المستلم"}</p>
        <p>ختم وتوقيع الوكالة</p>
      </div>
      <p style={{ marginTop: 80, fontSize: 11, color: "#6b7280", textAlign: "center" }}>طُبع بتاريخ {businessToday()}</p>
    </FinanceSheet>
  );
}
