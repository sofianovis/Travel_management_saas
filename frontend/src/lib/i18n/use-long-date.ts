import { useLocale } from "use-intl";

/** A date in words: "4 janvier 2027", "4 جانفي 2027"; without its year where the page already gives it, or with its day of the week. */
export function useLongDate({ year = true, weekday = false } = {}): (date: string) => string {
  // UTC on both sides: a date without a time never moves to the day before.
  const format = new Intl.DateTimeFormat(useLocale(), {
    weekday: weekday ? "long" : undefined,
    day: "numeric",
    month: "long",
    year: year ? "numeric" : undefined,
    timeZone: "UTC",
  });
  // French writes "1er mai", which Intl leaves as "1 mai". Arabic has no such form.
  return (date) => format.format(new Date(`${date}T00:00:00Z`)).replace(/(^| )1 (?=[a-zéû])/, "$11er ");
}
