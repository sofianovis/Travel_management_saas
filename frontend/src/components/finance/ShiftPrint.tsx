"use client";

import { useEffect, useEffectEvent, type CSSProperties } from "react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";
import { PrintSheet } from "@/components/data/PrintSheet";
import { useLetterhead } from "@/components/data/AgencyPrint";
import { useShift } from "@/lib/api/queries";
import { isTrouble } from "@/lib/api/reading";
import type { AgencySettings, ShiftDetail, ShiftEntry } from "@/lib/api/types";
import { formatDateTime, isolated } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { cancelledIn } from "./finance-utils";
import { CELL, FinanceSheet } from "./VoucherPrint";

/** A till on paper: as it stands while open, and once closed with what was counted, to be signed. */
export function ShiftPrint({ shift, onDone }: { shift: ShiftDetail; onDone: () => void }) {
  const { settings, logo, ready } = useLetterhead();
  return (
    <PrintSheet title="shift" ready={ready} onDone={onDone}>
      <ShiftSheet shift={shift} settings={settings} logo={logo} />
    </PrintSheet>
  );
}

/** The same for a till of the history, read when it is asked for. */
export function SavedShiftPrint({ id, onDone }: { id: string; onDone: () => void }) {
  const t = useTranslations("finance.shift");
  const { data, error } = useShift(id);
  const giveUp = useEffectEvent((why: Error) => {
    // A refusal has shown its own message.
    if (isTrouble(why)) toast.error(t("loadFailed"));
    onDone();
  });
  useEffect(() => {
    if (error) giveUp(error);
  }, [error]);
  return data ? <ShiftPrint shift={data} onDone={onDone} /> : null;
}

const CROSSED: CSSProperties = { textDecoration: "line-through", color: "#6b7280" };

function ShiftSheet({ shift, settings, logo }: { shift: ShiftDetail; settings?: AgencySettings; logo: string | null }) {
  const t = useTranslations("print.shift");
  const money = useMoney();
  const { closedAt, actualEndingCash, discrepancy, gapReason, financeTransactions: entries } = shift;
  const gap = discrepancy ?? 0;
  const cancelled = cancelledIn(entries);
  const summary: Array<[string, string]> = [
    [t("holder"), [shift.user?.name, shift.branch?.name].filter(Boolean).join(" · ")],
    [t("start"), money(shift.startingCash)],
    [t("cashIn"), money(shift.cashIn)],
    [t("cashOut"), money(shift.cashOut)],
    [t("expected"), money(shift.expectedCash)],
  ];
  if (actualEndingCash !== null) {
    summary.push([t("counted"), money(actualEndingCash)]);
    summary.push([t("gap"), gap === 0 ? t("even") : t(gap < 0 ? "short" : "over", { amount: money(Math.abs(gap)) })]);
  }
  if (gapReason) summary.push([t("reason"), gapReason]);
  if (cancelled.count > 0) summary.push([t("cancelled"), t("cancelledTotal", { count: cancelled.count, amount: money(cancelled.amount) })]);
  const subtitle = closedAt
    ? t("openedClosed", { from: isolated(formatDateTime(shift.openedAt)), to: isolated(formatDateTime(closedAt)) })
    : t("opened", { date: isolated(formatDateTime(shift.openedAt)) });

  return (
    <FinanceSheet title={t("title")} subtitle={subtitle} settings={settings} logo={logo}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14, marginBottom: 24 }}>
        <tbody>
          {summary.map(([label, value]) => (
            <tr key={label}>
              <td style={{ ...CELL, width: "35%" }}>{label}</td>
              <td style={{ ...CELL, fontWeight: "bold" }}>
                <bdi>{value}</bdi>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
        <tbody>
          {entries.map((entry) => (
            <EntryLine key={entry.id} entry={entry} />
          ))}
        </tbody>
      </table>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 40, marginTop: 60, fontWeight: "bold", breakInside: "avoid" }}>
        <p>{t("signature", { line: "................................" })}</p>
        {closedAt && <p>{t("managerSignature", { line: "................................" })}</p>}
      </div>
    </FinanceSheet>
  );
}

/** Cancelled and bounced entries stay on the sheet, crossed out: their number is in the journal. */
function EntryLine({ entry }: { entry: ShiftEntry }) {
  const t = useTranslations("print.shift");
  const labels = useTranslations("labels");
  const money = useMoney();
  const method = labels(`paymentMethod.${entry.method}`);
  const dead = entry.status === "voided" || entry.status === "bounced";
  const crossed = dead ? { ...CELL, ...CROSSED } : CELL;
  return (
    <tr style={{ breakInside: "avoid" }}>
      <td style={crossed}>{entry.reference}</td>
      <td style={CELL}>
        <span style={dead ? CROSSED : undefined}>{labels(`transactionCategory.${entry.category}`)}</span>
        {dead && (
          <div style={{ fontSize: 11, marginTop: 2 }}>
            {[labels(`transactionStatus.${entry.status}`), entry.statusNote, entry.cancelledAfter && t("cancelledAfter")].filter(Boolean).join(" · ")}
          </div>
        )}
      </td>
      <td style={crossed}>{entry.status === "pending" ? t("pending", { method }) : method}</td>
      <td style={crossed}>
        {entry.type === "income" ? "+" : "−"}
        {money(entry.amount)}
      </td>
    </tr>
  );
}
