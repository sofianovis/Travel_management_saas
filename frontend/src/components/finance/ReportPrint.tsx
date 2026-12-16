"use client";

import { Fragment } from "react";
import type { FinanceReport } from "@/lib/api/types";
import { formatMoney } from "@/lib/format";
import { PAYMENT_METHOD_LABELS, TRANSACTION_CATEGORY_LABELS } from "@/lib/labels";
import { CELL, FinanceSheet } from "./VoucherPrint";

const TABLE = { width: "100%", borderCollapse: "collapse", fontSize: 14 } as const;
const BOLD = { ...CELL, fontWeight: "bold" } as const;
const SECTIONS = [
  { type: "income", title: "المقبوضات" },
  { type: "expense", title: "المدفوعات" },
] as const;

/** Prints the cash report of a period, then calls `onDone`. */
export function ReportPrint({ report, onDone }: { report: FinanceReport; onDone: () => void }) {
  return (
    <FinanceSheet
      title="التقرير المالي"
      subtitle={`من ${report.from} إلى ${report.to}`}
      fileName={`report_${report.from}_${report.to}`}
      onDone={onDone}
    >
      <table style={TABLE}>
        <tbody>
          {SECTIONS.map(({ type, title }) => (
            <Fragment key={type}>
              <tr>
                <td colSpan={2} style={{ ...BOLD, background: "#f3f4f6" }}>
                  {title}
                </td>
              </tr>
              {report.categories
                .filter((c) => c.type === type)
                .map((c) => (
                  <tr key={c.category}>
                    <td style={CELL}>{TRANSACTION_CATEGORY_LABELS[c.category]}</td>
                    <td style={CELL}>{formatMoney(c.amount)}</td>
                  </tr>
                ))}
              <tr>
                <td style={BOLD}>المجموع</td>
                <td style={BOLD}>{formatMoney(report[type])}</td>
              </tr>
            </Fragment>
          ))}
          <tr>
            <td style={{ ...BOLD, fontSize: 17 }}>الصافي</td>
            <td style={{ ...BOLD, fontSize: 17 }}>{formatMoney(report.net)}</td>
          </tr>
        </tbody>
      </table>
      <h3 style={{ margin: "30px 0 8px", fontSize: 15 }}>حسب طريقة الدفع</h3>
      <table style={TABLE}>
        <tbody>
          <tr>
            {["الطريقة", "المقبوضات", "المدفوعات", "الصافي"].map((head) => (
              <td key={head} style={{ ...CELL, color: "#6b7280" }}>
                {head}
              </td>
            ))}
          </tr>
          {report.methods.map((m) => (
            <tr key={m.method}>
              <td style={CELL}>{PAYMENT_METHOD_LABELS[m.method]}</td>
              <td style={CELL}>{formatMoney(m.income)}</td>
              <td style={CELL}>{formatMoney(m.expense)}</td>
              <td style={BOLD}>{formatMoney(m.net)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </FinanceSheet>
  );
}
