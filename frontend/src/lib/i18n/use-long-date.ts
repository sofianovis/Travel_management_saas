import { useLocale } from "use-intl";

/** A date as customers read it: "4 janvier 2027", "4 جانفي 2027"; without its year where the page already gives it. */
export function useLongDate(withYear = true): (date: string) => string {
  // UTC on both sides: a date without a time never moves to the day before.
  const format = new Intl.DateTimeFormat(useLocale(), { day: "numeric", month: "long", year: withYear ? "numeric" : undefined, timeZone: "UTC" });
  // French writes "1er mai", which Intl leaves as "1 mai". Arabic has no such form.
  return (date) => format.format(new Date(`${date}T00:00:00Z`)).replace(/^1 (?=[a-z])/, "1er ");
}
