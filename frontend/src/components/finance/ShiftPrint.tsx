"use client";

import { useSessionUser } from "@/components/shell/SessionContext";
import type { CurrentShift } from "@/lib/api/types";
import { formatDateTime, formatMoney } from "@/lib/format";
import { PAYMENT_METHOD_LABELS, TRANSACTION_CATEGORY_LABELS } from "@/lib/labels";
import { CELL, FinanceSheet } from "./VoucherPrint";

/** The open shift on paper, to be signed when the drawer is handed over. */
export function ShiftPrint({ shift, onDone }: { shift: CurrentShift; onDone: () => void }) {
  // The open shift is always the signed-in user's own.
  const user = useSessionUser();
  const summary: Array<[string, string]> = [
    ["المسؤول", [user?.name, shift.branch?.name].filter(Boolean).join(" · ")],
    ["المبلغ الافتتاحي", formatMoney(shift.startingCash)],
    ["دخل نقداً", formatMoney(shift.cashIn)],
    ["خرج نقداً", formatMoney(shift.cashOut)],
    ["المتوقع في الدرج", formatMoney(shift.expectedCash)],
  ];
  // Voided and bounced entries moved no money.
  const entries = shift.financeTransactions.filter((t) => t.status === "confirmed" || t.status === "pending");

  return (
    <FinanceSheet title="كشف الوردية" subtitle={`فُتحت في ${formatDateTime(shift.openedAt)}`} fileName="shift" onDone={onDone}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14, marginBottom: 24 }}>
        <tbody>
          {summary.map(([label, value]) => (
            <tr key={label}>
              <td style={CELL}>{label}</td>
              <td style={{ ...CELL, fontWeight: "bold" }}>{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
        <tbody>
          {entries.map((t) => (
            <tr key={t.id}>
              <td style={CELL}>{t.reference}</td>
              <td style={CELL}>{TRANSACTION_CATEGORY_LABELS[t.category]}</td>
              <td style={CELL}>
                {PAYMENT_METHOD_LABELS[t.method]}
                {t.status === "pending" && " (قيد التحصيل)"}
              </td>
              <td style={CELL}>
                {t.type === "income" ? "+" : "−"}
                {formatMoney(t.amount)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p style={{ marginTop: 60, fontWeight: "bold" }}>توقيع المسؤول: ................................</p>
    </FinanceSheet>
  );
}
