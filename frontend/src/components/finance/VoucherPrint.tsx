"use client";

import type { ReactNode } from "react";
import { useTranslations } from "use-intl";
import { AmountInWords, Letterhead, useLetterhead } from "@/components/data/AgencyPrint";
import { PrintSheet } from "@/components/data/PrintSheet";
import type { AgencySettings, LedgerEntry } from "@/lib/api/types";
import { businessToday } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { useNotes } from "@/lib/notes";
import { partyOf } from "./finance-utils";

/** Style of a cell in the printed tables. */
export const CELL = { padding: "10px 8px", borderBottom: "1px solid #e5e7eb", textAlign: "start" } as const;

/** A printed page with the agency's letterhead on top. Inline styles: only the HTML reaches the print window. */
export function FinanceSheet({
  title,
  subtitle,
  settings,
  logo,
  children,
}: {
  title: string;
  subtitle: string;
  settings?: AgencySettings;
  logo: string | null;
  children: ReactNode;
}) {
  return (
    <div style={{ padding: 40, color: "#1F2937", background: "white" }}>
      <Letterhead settings={settings} logo={logo}>
        <h2 style={{ margin: 0, fontSize: 18 }}>{title}</h2>
        <p style={{ margin: "4px 0 0", fontWeight: "bold" }}>{subtitle}</p>
      </Letterhead>
      {children}
    </div>
  );
}

/** Prints a receipt (money in) or a payment voucher (money out), then calls `onDone`. */
export function VoucherPrint({ entry, onDone }: { entry: LedgerEntry; onDone: () => void }) {
  const { settings, logo, ready } = useLetterhead();
  return (
    <PrintSheet title={entry.reference} ready={ready} onDone={onDone}>
      <Voucher entry={entry} settings={settings} logo={logo} />
    </PrintSheet>
  );
}

function Voucher({ entry, settings, logo }: { entry: LedgerEntry; settings?: AgencySettings; logo: string | null }) {
  const t = useTranslations("print.voucher");
  const notes = useNotes()(entry);
  const labels = useTranslations("labels");
  const money = useMoney();
  const income = entry.type === "income";
  const rows: Array<[string, string | null]> = [
    [income ? t("from") : t("to"), partyOf(entry)],
    [t("amount"), money(entry.amount)],
    [t("category"), labels(`transactionCategory.${entry.category}`)],
    [t("notes"), notes],
    [t("method"), labels(`paymentMethod.${entry.method}`)],
    [t("ref"), entry.ref],
    [t("by"), entry.createdBy?.name ?? null],
  ];

  return (
    <FinanceSheet title={income ? t("income") : t("expense")} subtitle={`${entry.reference} · ${entry.date}`} settings={settings} logo={logo}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 15 }}>
        <tbody>
          {rows
            .filter(([, value]) => value)
            .map(([label, value]) => (
              <tr key={label}>
                <td style={{ ...CELL, width: "25%", color: "#6b7280" }}>{label}</td>
                <td style={{ ...CELL, fontWeight: "bold" }}>
                  <bdi>{value}</bdi>
                </td>
              </tr>
            ))}
        </tbody>
      </table>
      <div style={{ marginTop: 16 }}>
        <AmountInWords label={t("inWords")} amount={entry.amount} />
      </div>
      {entry.status === "pending" && (
        <p style={{ marginTop: 20, padding: 12, border: "1px solid #fdba74", borderRadius: 8, fontSize: 13 }}>{t("pending")}</p>
      )}
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 70, padding: "0 40px", fontWeight: "bold" }}>
        <p>{income ? t("customerSign") : t("receiverSign")}</p>
        <p>{t("agencySign")}</p>
      </div>
      <p style={{ marginTop: 80, fontSize: 11, color: "#6b7280", textAlign: "center" }}>{t("printed", { date: businessToday() })}</p>
    </FinanceSheet>
  );
}
