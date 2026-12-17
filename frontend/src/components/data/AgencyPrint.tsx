import { useTranslations } from "use-intl";
import type { AgencySettings } from "@/lib/api/types";

/** The agency's details on printed documents. Styles are inline (see PrintSheet). */

const LINE = { margin: "4px 0 0", fontSize: 12, color: "#4b5563" } as const;

/** Under the agency's name: contacts, then its registration numbers. Only what is filled in Settings. */
export function AgencyLines({ settings }: { settings?: AgencySettings }) {
  const t = useTranslations("print");
  const contacts = [settings?.address, settings?.phone, settings?.email];
  const numbers = [
    ["RC", settings?.rc],
    ["NIF", settings?.nif],
    ["NIS", settings?.nis],
    ["AI", settings?.nai],
  ].map(([label, value]) => value && t("number", { label: label ?? "", value }));

  return [contacts, numbers].map((parts, i) => {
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

/** The agency's own terms, under receipts and contracts, as written in Settings (not translated). Nothing when none are written. */
export function AgencyTerms({ settings }: { settings?: AgencySettings }) {
  const t = useTranslations("print.terms");
  const blocks = [
    [t("booking"), settings?.bookingTerms],
    [t("cancellation"), settings?.cancellationPolicy],
  ];
  return blocks.map(
    ([title, text]) =>
      text && (
        <div key={title} style={{ marginTop: 14, fontSize: 12, lineHeight: 1.8 }}>
          <p style={{ margin: 0, fontWeight: "bold" }}>{title}</p>
          <p dir="auto" style={{ margin: 0, whiteSpace: "pre-line" }}>
            {text}
          </p>
        </div>
      ),
  );
}
