"use client";

import { useTranslations } from "use-intl";
import { PrintSheet } from "@/components/data/PrintSheet";
import { useLetterhead } from "@/components/data/AgencyPrint";
import type { AgencySettings, ProfitReport } from "@/lib/api/types";
import { isolatedDay } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { CELL, FinanceSheet } from "./VoucherPrint";
import { useLineName, usePercent } from "./profit-utils";

const TABLE = { width: "100%", borderCollapse: "collapse", fontSize: 13 } as const;
const BOLD = { ...CELL, fontWeight: "bold" } as const;
const HEAD = { ...CELL, color: "#6b7280" } as const;

/** Prints the profit report of a period, then calls `onDone`. */
export function ProfitPrint({ report, onDone }: { report: ProfitReport; onDone: () => void }) {
  const { settings, logo, ready } = useLetterhead();
  return (
    <PrintSheet title={`profits_${report.from}_${report.to}`} ready={ready} onDone={onDone}>
      <ProfitSheet report={report} settings={settings} logo={logo} />
    </PrintSheet>
  );
}

function ProfitSheet({ report, settings, logo }: { report: ProfitReport; settings?: AgencySettings; logo: string | null }) {
  const t = useTranslations("finance.profits");
  const sheet = useTranslations("print.profits");
  const period = useTranslations("print.report");
  const labels = useTranslations("labels");
  const money = useMoney();
  const percent = usePercent();
  const name = useLineName();
  const { total } = report;
  const row = (label: string, line: ProfitReport["total"], style: typeof CELL | typeof BOLD = CELL) => (
    <tr key={label}>
      <td style={style}>{label}</td>
      <td style={style}>{line.bookings}</td>
      <td style={style}>{money(line.sales)}</td>
      <td style={style}>{money(line.costs)}</td>
      <td style={BOLD}>{money(line.profit)}</td>
      <td style={style}>{percent(line.profit, line.sales)}</td>
    </tr>
  );
  return (
    <FinanceSheet
      title={sheet("title")}
      subtitle={`${period("period", { from: isolatedDay(report.from), to: isolatedDay(report.to) })} · ${sheet("groupedBy", { group: t(`groups.${report.groupBy}`) })}`}
      settings={settings}
      logo={logo}
    >
      <table style={TABLE}>
        <tbody>
          <tr>
            {[t(`groups.${report.groupBy}`), t("bookings"), t("sales"), t("costs"), t("profit"), t("margin")].map((head) => (
              <td key={head} style={HEAD}>
                {head}
              </td>
            ))}
          </tr>
          {report.lines.map((line) => row(name(report.groupBy, line), line))}
          {row(t("total"), total, BOLD)}
        </tbody>
      </table>

      <h3 style={{ margin: "30px 0 8px", fontSize: 15 }}>{t("resultTitle")}</h3>
      <table style={TABLE}>
        <tbody>
          <tr>
            <td style={CELL}>{t("grossProfit")}</td>
            <td style={BOLD}>{money(total.profit)}</td>
          </tr>
          {report.otherIncome.categories.map((c) => (
            <tr key={`in-${c.category}`}>
              <td style={CELL}>
                + {t("otherIncome")} · {labels(`transactionCategory.${c.category}`)}
              </td>
              <td style={CELL}>{money(c.amount)}</td>
            </tr>
          ))}
          {report.expenses.categories.map((c) => (
            <tr key={`out-${c.category}`}>
              <td style={CELL}>
                − {t("expenses")} · {labels(`transactionCategory.${c.category}`)}
              </td>
              <td style={CELL}>{money(c.amount)}</td>
            </tr>
          ))}
          <tr>
            <td style={{ ...BOLD, fontSize: 16 }}>{t("result")}</td>
            <td style={{ ...BOLD, fontSize: 16 }}>{money(report.result)}</td>
          </tr>
        </tbody>
      </table>
      {report.supplierPayments.count > 0 && (
        <p style={{ marginTop: 12, fontSize: 12, color: "#6b7280" }}>
          {t("supplierPayments", { amount: money(report.supplierPayments.amount), count: report.supplierPayments.count })}
        </p>
      )}
      {report.withoutCost.count > 0 && (
        <p style={{ marginTop: 6, fontSize: 12, color: "#9a3412" }}>
          {t("withoutCostTitle", { count: report.withoutCost.count })} · {t("withoutCostHelp")}
        </p>
      )}
    </FinanceSheet>
  );
}
