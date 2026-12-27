import { useTranslations } from "use-intl";
import type { DueSummary } from "@/lib/api/types";
import { dayFirst } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";

/** The lines of a WhatsApp message that name what is late and what comes next, with their dates. */
export function useDueMessage(): (due: DueSummary) => string[] {
  const t = useTranslations("payments.message");
  const money = useMoney();
  return ({ late, next }) => [
    ...(late ? [t("late", { amount: money(late.amount), date: dayFirst(late.since) })] : []),
    ...(next ? [t("next", { amount: money(next.amount), date: dayFirst(next.dueOn) })] : []),
  ];
}
