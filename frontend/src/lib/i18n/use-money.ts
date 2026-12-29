import { useLocale, useTranslations } from "use-intl";

/** Writes an amount in the reader's language: "9.500 دج", "9 500 DA". Centimes only when there are some. */
export function useMoney(): (value: number) => string {
  const t = useTranslations("common");
  const locale = useLocale();
  return (value) => t("money", { amount: value.toLocaleString(locale) });
}
