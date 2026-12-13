import { DATE_ONLY_PATTERN } from './validation/rules.js';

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

/** True for a real calendar day in YYYY-MM-DD form (refuses 2026-02-31). */
export function isCalendarDate(value: unknown): boolean {
  if (typeof value !== 'string' || !DATE_ONLY_PATTERN.test(value)) return false;
  const date = dateOnly(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Today's date (UTC), as stored in a DATE column. */
export const today = (): Date => dateOnly(new Date().toISOString().slice(0, 10));

/** True when `end` is a day before `start`; false if either is missing. */
export const endsBeforeStart = (start?: Date | null, end?: Date | null): boolean =>
  !!start && !!end && end.getTime() < start.getTime();
