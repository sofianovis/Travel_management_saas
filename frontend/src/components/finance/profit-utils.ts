import { useLocale, useTranslations } from "use-intl";
import type { BookingType, ProfitGroup, ProfitLine } from "@/lib/api/types";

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
export function usePercent(): (part: number, whole: number) => string {
  const common = useTranslations("common");
  const locale = useLocale();
  return (part, whole) =>
    whole === 0 ? "—" : common("percent", { value: ((part / whole) * 100).toLocaleString(locale, { maximumFractionDigits: 1 }) });
}
