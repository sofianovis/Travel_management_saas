import { DATE_ONLY_PATTERN, FIRST_DAY, LAST_DAY } from './validation/rules.js';

/**
 * Calendar dates (step 8, audit Q4). Columns such as a booking's date are
 * `DATE` in the database and a JS Date at 00:00 UTC in code. The API takes and
 * returns them as "YYYY-MM-DD" (DTOs validate the string, services convert
 * with `dateOnly`, the response serializer turns them back).
 */

/** "YYYY-MM-DD" -> Date at 00:00 UTC; null and undefined pass through. */
export function dateOnly(value: string): Date;
export function dateOnly(value: string | null): Date | null;
export function dateOnly(value: string | undefined): Date | undefined;
export function dateOnly(value: string | null | undefined): Date | null | undefined;
export function dateOnly(value: string | null | undefined): Date | null | undefined {
  return value == null ? value : new Date(`${value}T00:00:00.000Z`);
}

/** A DATE column as "YYYY-MM-DD"; null passes through. */
export function dayOf(date: Date): string;
export function dayOf(date: Date | null): string | null;
export function dayOf(date: Date | null): string | null {
  return date && date.toISOString().slice(0, 10);
}

/** A "YYYY-MM-DD" day as people read it: "27/12/2026". For messages and the activity log only: the API keeps the first form. */
export const dayFirst = (day: string): string => day.split('-').reverse().join('/');

/** True for a real calendar day in YYYY-MM-DD form (refuses 2026-02-31), in the years people mean (refuses 0026). */
export function isCalendarDate(value: unknown): boolean {
  if (typeof value !== 'string' || !DATE_ONLY_PATTERN.test(value)) return false;
  if (value < FIRST_DAY || value > LAST_DAY) return false;
  const date = dateOnly(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/**
 * The agencies' time zone. Algeria is UTC+1 all year (no daylight saving);
 * "today" in UTC would date a payment taken between 00:00 and 01:00 to the
 * day before.
 */
export const BUSINESS_TIME_ZONE = 'Africa/Algiers';

/** en-CA formats dates as YYYY-MM-DD. */
const businessDay = new Intl.DateTimeFormat('en-CA', { timeZone: BUSINESS_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });

/** The calendar day in Algeria at `now`, as "YYYY-MM-DD". */
export const businessDate = (now: Date = new Date()): string => businessDay.format(now);

/** Today's date in Algeria, as stored in a DATE column. */
export const today = (): Date => dateOnly(businessDate());

/** True when `end` is a day before `start`; false if either is missing. */
export const endsBeforeStart = (start?: Date | null, end?: Date | null): boolean =>
  !!start && !!end && end.getTime() < start.getTime();

/** The instant a business day starts ("YYYY-MM-DD" at 00:00 in Algiers), to filter timestamps by day. */
export const businessDayStart = (day: string): Date => new Date(`${day}T00:00:00.000+01:00`);

/** The day `days` after (or before) `day`, as "YYYY-MM-DD". */
export function addDays(day: string, days: number): string {
  const date = dateOnly(day);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** The same day `months` later (or earlier), or the month's last day when it is shorter: 31 March - 1 month = 28 February. */
export function addMonths(day: string, months: number): string {
  const date = dateOnly(day);
  const wanted = date.getUTCDate();
  // From the 1st, so that no month is jumped over.
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(wanted, lastDay));
  return date.toISOString().slice(0, 10);
}
