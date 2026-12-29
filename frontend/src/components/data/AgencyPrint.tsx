import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "use-intl";
import { queryKeys, useAgencySettings } from "@/lib/api/queries";
import type { AgencySettings } from "@/lib/api/types";
import { fetchFileDataUrl } from "@/lib/files";
import { amountInWords } from "@/lib/i18n/amount-words";
import { toLanguage } from "@/lib/i18n/config";

/** The agency's details on printed documents. Styles are inline (see PrintSheet). */

const LINE = { margin: "4px 0 0", fontSize: 12, color: "#4b5563" } as const;

/**
 * What every printed document needs from the agency: its settings and its
 * logo. `ready` is false until both are there, so a document is never printed
 * without its header; a logo that cannot be read is left out rather than
 * holding the print back.
 */
export function useLetterhead() {
  const { data: settings } = useAgencySettings();
  const logoId = settings?.logoFileId ?? null;
  const logo = useQuery({
    // Under the settings, so saving them (a new logo) refreshes it.
    queryKey: [...queryKeys.settings, "logo", logoId],
    // The print window receives only HTML, so the image travels inside it as a data: URL.
    queryFn: () => fetchFileDataUrl(logoId ?? ""),
    enabled: logoId !== null,
    staleTime: Infinity,
    retry: false,
  });
  return { settings, logo: logo.data ?? null, ready: settings !== undefined && (logoId === null || !logo.isPending) };
}

/**
 * The top of every printed document (phase 1, piece 5): the logo, the
 * agency's name, contacts, registration numbers and licence. `children`, on
 * the other side, is the document's own title and number.
 */
export function Letterhead({ settings, logo, children }: { settings?: AgencySettings; logo: string | null; children?: ReactNode }) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "flex-start",
        gap: 20,
        borderBottom: "2px solid #1F2937",
        paddingBottom: 16,
        marginBottom: 20,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        {logo && (
          // A data: URL made for this print; next/image has nothing to add.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo} alt="" style={{ maxHeight: 72, maxWidth: 140, objectFit: "contain" }} />
        )}
        <div>
          <h1 style={{ margin: 0, fontSize: 20 }}>{settings?.agencyName}</h1>
          <AgencyLines settings={settings} />
        </div>
      </div>
      {children && <div style={{ textAlign: "end" }}>{children}</div>}
    </div>
  );
}

/** Under the agency's name: contacts, registration numbers, then the licence. Only what is filled in Settings. */
function AgencyLines({ settings }: { settings?: AgencySettings }) {
  const t = useTranslations("print");
  const labels = useTranslations("labels");
  const contacts = [settings?.address, settings?.phone, settings?.email];
  const numbers = [
    ["RC", settings?.rc],
    ["NIF", settings?.nif],
    ["NIS", settings?.nis],
    ["AI", settings?.nai],
  ].map(([label, value]) => value && t("number", { label: label ?? "", value }));
  const licence = [
    settings?.licenceNumber && t("licence", { number: settings.licenceNumber }),
    settings?.licenceCategory && labels(`licenceCategory.${settings.licenceCategory}`),
  ];

  return [contacts, numbers, licence].map((parts, i) => {
    const filled = parts.filter(Boolean);
    return (
      filled.length > 0 && (
        <p key={i} style={LINE}>
          {filled.map((part, j) => (
            // <bdi> keeps phone and registration numbers in order whatever the direction of the text.
            <span key={j}>
              {j > 0 && " · "}
              <bdi>{part}</bdi>
            </span>
          ))}
        </p>
      )
    );
  });
}

/** An amount in letters, in the language the document is printed in (the locale of PrintSheet's provider). */
export function useAmountInWords() {
  const language = toLanguage(useLocale().split("-")[0]);
  return (amount: number) => amountInWords(amount, language);
}

/** "Amount in letters: ..." under the figures of receipts, vouchers and contracts. Nothing for an amount of zero. */
export function AmountInWords({ label, amount }: { label: string; amount: number }) {
  const words = useAmountInWords()(amount);
  if (!words || amount <= 0) return null;
  return (
    <p style={{ margin: "0 0 20px", fontSize: 13 }}>
      <span style={{ color: "#6b7280" }}>{label}</span> <span style={{ fontWeight: "bold" }}>{words}</span>
    </p>
  );
}

/**
 * The agency's own terms, under receipts and contracts, as written in Settings
 * (not translated). Nothing when none are written. `cancellation` is false on
 * a document that carries its own cancellation rules.
 */
export function AgencyTerms({ settings, cancellation = true }: { settings?: AgencySettings; cancellation?: boolean }) {
  const t = useTranslations("print.terms");
  const blocks = [
    [t("booking"), settings?.bookingTerms],
    [t("cancellation"), cancellation && settings?.cancellationPolicy],
  ] as const;
  return blocks.map(
    ([title, text]) =>
      text && (
        <div key={title} style={{ marginTop: 14, fontSize: 12, lineHeight: 1.8 }}>
          <p style={{ margin: 0, fontWeight: "bold", breakAfter: "avoid" }}>{title}</p>
          <p dir="auto" style={{ margin: 0, whiteSpace: "pre-line" }}>
            {text}
          </p>
        </div>
      ),
  );
}
