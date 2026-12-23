import { useTranslations } from "use-intl";
import type { AgreedTerms, CancellationStep, PriceShare } from "@/lib/api/types";
import { useMoney } from "./use-money";

/** Payment and cancellation terms in words: "30 % of the trip's price", "Less than 15 days before the departure". */
export function useTermsText() {
  const t = useTranslations("umrahTerms");
  const money = useMoney();
  /** A deposit is always a part of the price; a cancellation percentage follows the agency's rule. */
  const share = ({ unit, value }: PriceShare, base: AgreedTerms["base"] = "price") =>
    unit === "amount" ? t("perPerson", { amount: money(value) }) : t(`percentOf.${base}`, { value });
  return {
    share,
    /** When a step starts to apply. */
    when: ({ days }: CancellationStep) => (days === null ? t("fromBooking") : t("lessThan", { days })),
    /** What the agency keeps then. */
    keeps: (step: CancellationStep, base: AgreedTerms["base"]) => (step.value === 0 ? t("keepsNothing") : t("keeps", { share: share(step, base) })),
  };
}
