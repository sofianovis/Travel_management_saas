import { useTranslations } from "use-intl";
import { useMoney } from "@/lib/i18n/use-money";

/** Under a total still to collect: the part of it that is late, the only one in red. Nothing until it is read. */
export function LateNote({ amount }: { amount?: number }) {
  const t = useTranslations("payments.total");
  const money = useMoney();
  if (amount === undefined) return null;
  return amount > 0 ? <span className="font-bold text-red-700">{t("late", { amount: money(amount) })}</span> : t("onTime");
}
