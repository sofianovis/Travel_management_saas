/** Small display helpers shared by the pages. */

/** "9.500 دج", with centimes only when there are some. */
export const formatMoney = (value: number) => `${value.toLocaleString("ar-DZ")} دج`;

/** en-CA formats dates as YYYY-MM-DD. */
const algiersDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Algiers", year: "numeric", month: "2-digit", day: "2-digit" });

/** Today in Algeria as "YYYY-MM-DD", whatever the computer's time zone (the API counts days the same way). */
export const businessToday = (now: Date = new Date()) => algiersDay.format(now);

/** Whole days from today to a "YYYY-MM-DD" date; negative when it has passed. */
export const daysUntil = (date: string, today = businessToday()) => Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000);

/** wa.me link for an Algerian number (0XXXXXXXXX becomes +213XXXXXXXXX), with an optional message. */
export function whatsappUrl(phone: string | null, text?: string): string | null {
  const digits = phone?.replace(/[^\d+]/g, "");
  if (!digits) return null;
  const number = digits.startsWith("0") ? `213${digits.slice(1)}` : digits.replace(/^\+/, "");
  return `https://wa.me/${number}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}
