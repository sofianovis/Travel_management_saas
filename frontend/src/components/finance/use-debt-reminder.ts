import { useTranslations } from "use-intl";
import { useDueMessage } from "@/components/payments/use-due-message";
import type { Debt } from "@/lib/api/types";
import { whatsappUrl } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";

/** Writes the WhatsApp message that reminds a customer of what is left to pay; null without a phone number. */
export function useDebtReminder(): (debt: Debt) => string | null {
  const t = useTranslations("finance.reminder");
  const money = useMoney();
  const dueLines = useDueMessage();
  return (debt) =>
    whatsappUrl(
      debt.phone,
      [
        t("hello", { name: debt.customerName }),
        t("due", { reference: debt.reference, amount: money(debt.remaining) }),
        ...dueLines(debt),
        t("bye"),
      ].join("\n"),
    );
}
