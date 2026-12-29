/**
 * Reads amounts, digits and days the way people type them (docs/FORMS.md).
 * Kept free of imports so `npm test` can run it with Node alone.
 */

/** Arabic (٠-٩) and Persian (۰-۹) digits as 0-9. */
export const westernDigits = (text: string) => text.replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 0xf));

/** Groups of three with a space, a point or a comma between them, or digits alone; then at most two decimals. */
const WHOLE = /[1-9]\d{0,2}(?: \d{3})+|[1-9]\d{0,2}(?:\.\d{3})+|[1-9]\d{0,2}(?:,\d{3})+|\d+/;
const AMOUNT = new RegExp(`^(${WHOLE.source})(?:([.,])(\\d{0,2}))?$`);

/**
 * An amount as typed in Algeria, as the API reads it: "185.000", "185 000"
 * and "١٨٥٠٠٠" are "185000"; "1.250,5" is "1250.5". A text that is not
 * clearly an amount comes back as it is, for the form to refuse: nothing is guessed.
 */
export function readAmount(typed: string): string {
  // Marks of writing direction come along with a pasted Arabic amount.
  const text = westernDigits(typed)
    .replace(/[\u200e\u200f\u2066-\u2069]/g, "")
    .replace(/[\s٬'’]/g, " ")
    .replace(/[٫،]/g, ",")
    .trim();
  const [, whole, mark, decimals] = AMOUNT.exec(text) ?? [];
  // "1.234.5": the same mark cannot part the thousands and the centimes.
  if (whole === undefined || (mark && whole.includes(mark))) return text;
  return whole.replace(/\D/g, "") + (decimals ? `.${decimals}` : "");
}

/** What a date field holds when only part of the date was typed: a day nobody means, that the forms refuse. */
export const UNFINISHED_DATE = "0001-01-01";

/** The API's limits (backend/src/common/dates.ts). */
export const FIRST_DAY = "1900-01-01";
export const LAST_DAY = "2100-12-31";

/** Whether a "YYYY-MM-DD" text is a day the application accepts: "0026-03-05" is a year half typed. */
export const isUsableDay = (day: string) => /^\d{4}-\d{2}-\d{2}$/.test(day) && day >= FIRST_DAY && day <= LAST_DAY;

/** A date of a form being filled, to work out something else from: "" until it is whole. */
export const usableDay = (day: string) => (isUsableDay(day) ? day : "");
