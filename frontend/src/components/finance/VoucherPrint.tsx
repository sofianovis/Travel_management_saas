"use client";

import type { ReactNode } from "react";
import { useTranslations } from "use-intl";
import { AmountInWords, Letterhead, useLetterhead } from "@/components/data/AgencyPrint";
import { PrintSheet } from "@/components/data/PrintSheet";
import type { ShownBranch } from "@/components/shell/use-shown-branch";
import { useBookingDebt } from "@/lib/api/queries";
import { isTrouble } from "@/lib/api/reading";
import type { AgencySettings, Debt, LedgerEntry } from "@/lib/api/types";
import { businessToday, isolated, isolatedDay } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { useNotes } from "@/lib/notes";
import { partyOf, twoBranches } from "./finance-utils";

/** Style of a cell in the printed tables. */
export const CELL = { padding: "10px 8px", borderBottom: "1px solid #e5e7eb", textAlign: "start" } as const;

/** A printed page with the agency's letterhead on top. Inline styles: only the HTML reaches the print window. */
export function FinanceSheet({
  title,
  subtitle,
  settings,
  scope,
  logo,
  children,
}: {
  title: string;
  subtitle: string;
  /** Under it: whose money the page counts (<PrintedScope>). */
  scope?: ReactNode;
  settings?: AgencySettings;
  logo: string | null;
  children: ReactNode;
}) {
  return (
    <div style={{ padding: 40, color: "#1F2937", background: "white" }}>
      <Letterhead settings={settings} logo={logo}>
        <h2 style={{ margin: 0, fontSize: 18 }}>{title}</h2>
        <p style={{ margin: "4px 0 0", fontWeight: "bold" }}>{subtitle}</p>
        {scope}
      </Letterhead>
      {children}
    </div>
  );
}

/** Whose money a printed report counts: the branch, and the person when they only see their own entries. */
export function PrintedScope({ branch, own }: { branch: ShownBranch | null; own?: string }) {
  const t = useTranslations("print.scope");
  const lines = [branch && (branch === "all" ? t("all") : t("branch", { name: isolated(branch.name) })), own && t("own", { name: isolated(own) })];
  return lines.map(
    (line) =>
      line && (
        <p key={line} style={{ margin: "4px 0 0", fontSize: 13 }}>
          {line}
        </p>
      ),
  );
}

/**
 * Prints a receipt (money in) or a payment voucher (money out), then calls
 * `onDone`. The receipt of a booking also says what is left to pay, and when.
 */
export function VoucherPrint({ entry, onDone }: { entry: LedgerEntry; onDone: () => void }) {
  const { settings, logo, ready } = useLetterhead();
  const received = entry.type === "income" && (entry.status === "confirmed" || entry.status === "pending");
  const bookingId = received ? (entry.bookingId ?? entry.umrahBookingId) : null;
  // The receipt is still worth printing when this is refused; without an answer it waits, or it would lack what is left to pay.
  const { data: debt, error } = useBookingDebt(bookingId);
  const debtKnown = bookingId === null || debt !== undefined || (error !== null && !isTrouble(error));
  return (
    <PrintSheet title={entry.reference} ready={ready && debtKnown} onDone={onDone}>
      <Voucher entry={entry} debt={debt ?? null} settings={settings} logo={logo} />
    </PrintSheet>
  );
}

/** What is still due on the booking today, and by when. */
function LeftToPay({ debt }: { debt: Debt }) {
  const t = useTranslations("print.voucher");
  const money = useMoney();
  return (
    <div style={{ marginTop: 20, padding: 12, border: "1px solid #e5e7eb", borderRadius: 8, fontSize: 13, breakInside: "avoid" }}>
      <b>{t("left", { reference: isolated(debt.reference), date: isolatedDay(businessToday()), amount: money(debt.remaining) })}</b>
      {debt.dates.length > 0 && (
        <ul style={{ margin: "8px 0 0", paddingInlineStart: 20 }}>
          {debt.dates.map(({ dueOn, amount }) => (
            <li key={dueOn} style={{ marginTop: 2 }}>
              {t(dueOn < businessToday() ? "leftLate" : "leftOn", { date: isolatedDay(dueOn), amount: money(amount) })}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Voucher({ entry, debt, settings, logo }: { entry: LedgerEntry; debt: Debt | null; settings?: AgencySettings; logo: string | null }) {
  const t = useTranslations("print.voucher");
  const notes = useNotes()(entry);
  const labels = useTranslations("labels");
  const money = useMoney();
  const income = entry.type === "income";
  const branches = twoBranches(entry);
  const rows: Array<[string, string | null]> = [
    [income ? t("from") : t("to"), partyOf(entry)],
    [t("amount"), money(entry.amount)],
    [t("category"), labels(`transactionCategory.${entry.category}`)],
    [t("notes"), notes],
    [t("method"), labels(`paymentMethod.${entry.method}`)],
    [t("ref"), entry.ref],
    [t("branch"), branches && t("branches", branches)],
    [t("by"), entry.createdBy?.name ?? null],
  ];

  return (
    <FinanceSheet
      title={income ? t("income") : t("expense")}
      subtitle={`${isolated(entry.reference)} · ${isolatedDay(entry.date)}`}
      settings={settings}
      logo={logo}
    >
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
      {debt && <LeftToPay debt={debt} />}
      {entry.status === "pending" && (
        <p style={{ marginTop: 20, padding: 12, border: "1px solid #fdba74", borderRadius: 8, fontSize: 13 }}>{t("pending")}</p>
      )}
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 70, padding: "0 40px", fontWeight: "bold" }}>
        <p>{income ? t("customerSign") : t("receiverSign")}</p>
        <p>{t("agencySign")}</p>
      </div>
      <p style={{ marginTop: 80, fontSize: 11, color: "#6b7280", textAlign: "center" }}>{t("printed", { date: isolatedDay(businessToday()) })}</p>
    </FinanceSheet>
  );
}
