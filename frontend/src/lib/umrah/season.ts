import { businessToday } from "../format.ts";

/**
 * Umrah seasons (phase 2, piece 2, step B). A season carries the number of its
 * Hijri year, and opens right after the Hajj, on 14 Dhu al-Hijjah of the year
 * before: season 1448 opened on 31 May 2026. The API counts the same way
 * (backend: umrah-season.ts); here the season is proposed in the form.
 */

/** Seasons the API accepts. */
const SEASONS = { min: 1400, max: 1500 };
export const isSeason = (season: number) => Number.isInteger(season) && season >= SEASONS.min && season <= SEASONS.max;

/** Umm al-Qura is the official calendar of Saudi Arabia. */
const hijri = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", { timeZone: "UTC", year: "numeric", month: "numeric", day: "numeric" });

const DHU_AL_HIJJAH = 12;
const OPENING_DAY = 14;

/** The season a trip leaving on this day ("YYYY-MM-DD") belongs to. */
export function seasonOf(day: string): number {
  const parts = hijri.formatToParts(new Date(`${day}T00:00:00Z`));
  const read = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value);
  const opened = read("month") === DHU_AL_HIJJAH && read("day") >= OPENING_DAY;
  return read("year") + (opened ? 1 : 0);
}

/** Proposed for a programme: the season of its departure, or today's while it has no date. */
export const proposedSeason = (departure: string | null | undefined, today = businessToday()) => seasonOf(departure || today);

/** The Gregorian years a season runs over, which more people know: 1448 is [2026, 2027]. */
export function seasonYears(season: number): [number, number] {
  // Counted from the opening of 1448 in lunar years, right to a day or two.
  const opening = (n: number) => Date.UTC(2026, 4, 31) + (n - 1448) * 354.367 * 86_400_000;
  const year = (time: number) => new Date(time).getUTCFullYear();
  return [year(opening(season)), year(opening(season + 1) - 86_400_000)];
}
