import { useLocale, useTranslations } from "use-intl";
import type { BookingType, ProfitGroup, ProfitLine } from "@/lib/api/types";
import { profitTrust } from "@/lib/finance/profit";
import { useMoney } from "@/lib/i18n/use-money";

/** The profit report's service of Umrah bookings, beside the booking types. */
export const UMRAH_SERVICE = "umrah";

/** Names a booking type or Umrah, in the page's language. */
export function useServiceName(): (service: string) => string {
  const t = useTranslations("finance.profits");
  const labels = useTranslations("labels");
  return (service) => (service === UMRAH_SERVICE ? t("umrah") : labels(`bookingType.${service as BookingType}`));
}

/**
 * Names a line of the profit report. Services are named here; programmes,
 * employees and branches come named by the API, and a line without one is
 * "other services", "unknown" or "no branch".
 */
export function useLineName(): (group: ProfitGroup, line: ProfitLine) => string {
  const t = useTranslations("finance.profits");
  const service = useServiceName();
  return (group, line) => {
    if (group === "service" && line.key !== null) return service(line.key);
    if (line.key !== null && line.label) return line.label;
    if (group === "package") return t("otherServices");
    return group === "branch" ? t("noBranch") : t("unknownEmployee");
  };
}

/** The share of `part` in `whole` ("12.5%"), or a dash when there is nothing to share. */
function usePercent(): (part: number, whole: number) => string {
  const common = useTranslations("common");
  const locale = useLocale();
  return (part, whole) =>
    whole === 0 ? "—" : common("percent", { value: ((part / whole) * 100).toLocaleString(locale, { maximumFractionDigits: 1 }) });
}

/**
 * Writes a line's profit, never one that only comes from missing costs: "at
 * most" while some are missing, "enter the costs first" without any. `amount`:
 * a figure made from the line's profit, such as the period's result.
 */
export function useProfitTexts() {
  const t = useTranslations("finance.profits");
  const money = useMoney();
  const percent = usePercent();
  return {
    profitText: (line: ProfitLine, amount = line.profit) => {
      const trust = profitTrust(line);
      if (trust === "unknown") return t("enterCosts");
      return trust === "exact" ? money(amount) : t("atMost", { amount: money(amount) });
    },
    /** Its share of the sales, once every cost is known. */
    marginText: (line: ProfitLine) => (profitTrust(line) === "exact" ? percent(line.profit, line.sales) : "—"),
  };
}
