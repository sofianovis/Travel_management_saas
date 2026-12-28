import { westernDigits } from "./search-text.ts";

/** Small display helpers shared by the pages. */

/** `a - b` counted in centimes, so decimal amounts subtract exactly. */
export const subtractMoney = (a: number, b: number) => (Math.round(a * 100) - Math.round(b * 100)) / 100;

/**
 * Keeps a file name, a number or a date in one piece inside a sentence of the
 * other direction ("photo-02.jpg" would read "jpg.photo-02" in Arabic), with
 * invisible Unicode marks. For texts and labels; in the page itself, use <bdi>.
 */
export const isolated = (text: string) => `\u2068${text}\u2069`;

/**
 * A "YYYY-MM-DD" date as people read and write it here: "DD/MM/YYYY". Every
 * date shown goes through it (in the page, with <Day>), except in words
 * (use-long-date.ts). The API, date fields and exported lists keep the first form.
 */
export const dayFirst = (date: string) => date.split("-").reverse().join("/");

/** The same inside a sentence. */
export const isolatedDay = (date: string) => isolated(dayFirst(date));

/** en-CA formats dates as YYYY-MM-DD. */
const algiersDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Algiers", year: "numeric", month: "2-digit", day: "2-digit" });

const algiersTime = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Algiers", hour: "2-digit", minute: "2-digit" });

/** Today in Algeria as "YYYY-MM-DD", whatever the computer's time zone (the API counts days the same way). */
export const businessToday = (now: Date = new Date()) => algiersDay.format(now);

/** A timestamp as Algerian day and time: "16/12/2026 09:30", never cut between the two. */
export const formatDateTime = (timestamp: string) => {
  const at = new Date(timestamp);
  return `${dayFirst(algiersDay.format(at))}\u00a0${algiersTime.format(at)}`;
};

/** An account number in its printed groups: bank, branch, account, key. */
export const formatRib = (rib: string) => rib.replace(/^(\d{3})(\d{5})(\d{10})(\d{2})$/, "$1 $2 $3 $4");

/** Whole days from today to a "YYYY-MM-DD" date; negative when it has passed. */
export const daysUntil = (date: string, today = businessToday()) => Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000);

/** The day `days` after a "YYYY-MM-DD" date (before it when negative). */
export const addDays = (date: string, days: number) => new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);

/** The same day `months` later (or earlier), or the month's last day when it is shorter: 31 March - 1 month = 28 February. */
export function addMonths(date: string, months: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(day, lastDay))).toISOString().slice(0, 10);
}

/**
 * A phone number with its country, digits only: the Algerian 0XXXXXXXXX becomes
 * 213XXXXXXXXX. `country` is the one of a number typed without it. Empty without digits.
 */
export function internationalPhone(phone: string, country = "213"): string {
  const digits = phone.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) return digits.slice(1);
  if (digits.startsWith("00")) return digits.slice(2);
  if (digits.startsWith("0")) return `${country}${digits.slice(1)}`;
  // Its first 0 left out: with a country, a number has more digits than this.
  return digits && digits.length <= 9 ? `${country}${digits}` : digits;
}

/** Link that calls a phone number; null without one. */
export function telUrl(phone: string | null): string | null {
  const number = westernDigits(phone ?? "").replace(/[^\d+]/g, "");
  return number ? `tel:${number}` : null;
}

/** wa.me link for a phone number, with an optional message. */
export function whatsappUrl(phone: string | null, text?: string): string | null {
  const number = internationalPhone(phone ?? "");
  return number ? `https://wa.me/${number}${text ? `?text=${encodeURIComponent(text)}` : ""}` : null;
}
