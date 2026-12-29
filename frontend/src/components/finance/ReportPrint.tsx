"use client";

import { Fragment, type ReactNode } from "react";
import { useTranslations } from "use-intl";
import { PrintSheet } from "@/components/data/PrintSheet";
import { useLetterhead } from "@/components/data/AgencyPrint";
import { useCan, useSessionUser } from "@/components/shell/SessionContext";
import { useShownBranch } from "@/components/shell/use-shown-branch";
import type { AgencySettings, FinanceReport } from "@/lib/api/types";
import { isolatedDay } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { CELL, FinanceSheet, PrintedScope } from "./VoucherPrint";

const TABLE = { width: "100%", borderCollapse: "collapse", fontSize: 14 } as const;
const BOLD = { ...CELL, fontWeight: "bold" } as const;
const SECTIONS = ["income", "expense"] as const;

/** Prints the cash report of a period, then calls `onDone`. */
export function ReportPrint({ report, onDone }: { report: FinanceReport; onDone: () => void }) {
  const { settings, logo, ready } = useLetterhead();
  const branch = useShownBranch();
  const user = useSessionUser();
  const own = useCan()("journal.all") ? undefined : user.name;
  return (
    <PrintSheet title={`report_${report.from}_${report.to}`} ready={ready && branch !== undefined} onDone={onDone}>
      <ReportSheet report={report} scope={<PrintedScope branch={branch ?? null} own={own} />} settings={settings} logo={logo} />
    </PrintSheet>
  );
}

function ReportSheet({ report, scope, settings, logo }: { report: FinanceReport; scope: ReactNode; settings?: AgencySettings; logo: string | null }) {
  const t = useTranslations("print.report");
  const labels = useTranslations("labels");
  const money = useMoney();
  return (
    <FinanceSheet
      title={t("title")}
      subtitle={t("period", { from: isolatedDay(report.from), to: isolatedDay(report.to) })}
      scope={scope}
      settings={settings}
      logo={logo}
    >
      <table style={TABLE}>
        <tbody>
          {SECTIONS.map((type) => (
            <Fragment key={type}>
              <tr>
                <td colSpan={2} style={{ ...BOLD, background: "#f3f4f6" }}>
                  {t(type)}
                </td>
              </tr>
              {report.categories
                .filter((c) => c.type === type)
                .map((c) => (
                  <tr key={c.category}>
                    <td style={CELL}>{labels(`transactionCategory.${c.category}`)}</td>
                    <td style={CELL}>{money(c.amount)}</td>
                  </tr>
                ))}
              <tr>
                <td style={BOLD}>{t("total")}</td>
                <td style={BOLD}>{money(report[type])}</td>
              </tr>
            </Fragment>
          ))}
          <tr>
            <td style={{ ...BOLD, fontSize: 17 }}>{t("net")}</td>
            <td style={{ ...BOLD, fontSize: 17 }}>{money(report.net)}</td>
          </tr>
        </tbody>
      </table>
      <h3 style={{ margin: "30px 0 8px", fontSize: 15 }}>{t("byMethod")}</h3>
      <table style={TABLE}>
        <tbody>
          <tr>
            {[t("method"), t("income"), t("expense"), t("net")].map((head) => (
              <td key={head} style={{ ...CELL, color: "#6b7280" }}>
                {head}
              </td>
            ))}
          </tr>
          {report.methods.map((m) => (
            <tr key={m.method}>
              <td style={CELL}>{labels(`paymentMethod.${m.method}`)}</td>
              <td style={CELL}>{money(m.income)}</td>
              <td style={CELL}>{money(m.expense)}</td>
              <td style={BOLD}>{money(m.net)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </FinanceSheet>
  );
}
