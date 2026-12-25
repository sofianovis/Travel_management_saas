"use client";

import { useTranslations } from "use-intl";
import { PrintSheet } from "@/components/data/PrintSheet";
import { useSessionUser } from "@/components/shell/SessionContext";
import { useLetterhead } from "@/components/data/AgencyPrint";
import type { AgencySettings, CurrentShift } from "@/lib/api/types";
import { formatDateTime } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { CELL, FinanceSheet } from "./VoucherPrint";

/** The open shift on paper, to be signed when the drawer is handed over. */
export function ShiftPrint({ shift, onDone }: { shift: CurrentShift; onDone: () => void }) {
  const { settings, logo, ready } = useLetterhead();
  return (
    <PrintSheet title="shift" ready={ready} onDone={onDone}>
      <ShiftSheet shift={shift} settings={settings} logo={logo} />
    </PrintSheet>
  );
}

function ShiftSheet({ shift, settings, logo }: { shift: CurrentShift; settings?: AgencySettings; logo: string | null }) {
  const t = useTranslations("print.shift");
  const labels = useTranslations("labels");
  const money = useMoney();
  // The open shift is always the signed-in user's own.
  const user = useSessionUser();
  const summary: Array<[string, string]> = [
    [t("holder"), [user?.name, shift.branch?.name].filter(Boolean).join(" · ")],
    [t("start"), money(shift.startingCash)],
    [t("cashIn"), money(shift.cashIn)],
    [t("cashOut"), money(shift.cashOut)],
    [t("expected"), money(shift.expectedCash)],
  ];
  // Voided and bounced entries moved no money.
  const entries = shift.financeTransactions.filter((t) => t.status === "confirmed" || t.status === "pending");

  return (
    <FinanceSheet title={t("title")} subtitle={t("opened", { date: formatDateTime(shift.openedAt) })} settings={settings} logo={logo}>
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
          {entries.map((entry) => (
            <tr key={entry.id}>
              <td style={CELL}>{entry.reference}</td>
              <td style={CELL}>{labels(`transactionCategory.${entry.category}`)}</td>
              <td style={CELL}>
                {entry.status === "pending"
                  ? t("pending", { method: labels(`paymentMethod.${entry.method}`) })
                  : labels(`paymentMethod.${entry.method}`)}
              </td>
              <td style={CELL}>
                {entry.type === "income" ? "+" : "−"}
                {money(entry.amount)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p style={{ marginTop: 60, fontWeight: "bold" }}>{t("signature", { line: "................................" })}</p>
    </FinanceSheet>
  );
}
