import { businessDate } from '../common/dates.js';

/**
 * Umrah seasons (phase 2, piece 2, step B). A season carries the number of its
 * Hijri year: season 1448 opened on 31 May 2026. Saudi Arabia opens the next
 * one right after the Hajj, on 14 Dhu al-Hijjah, so the last days of a Hijri
 * year already belong to the season of the year after.
 *
 * The browser proposes the season the same way (frontend: lib/umrah/season.ts).
 */

/** Seasons accepted. Same bounds as the database CHECK `UmrahPackage_season_check`. */
export const SEASONS = { min: 1400, max: 1500 } as const;

/** Umm al-Qura is the official calendar of Saudi Arabia. */
const hijri = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { timeZone: 'UTC', year: 'numeric', month: 'numeric', day: 'numeric' });

const DHU_AL_HIJJAH = 12;
const OPENING_DAY = 14;

/** The season a trip leaving on this day ("YYYY-MM-DD") belongs to. */
export function seasonOf(day: string): number {
  const parts = hijri.formatToParts(new Date(`${day}T00:00:00Z`));
  const read = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value);
  const opened = read('month') === DHU_AL_HIJJAH && read('day') >= OPENING_DAY;
  return read('year') + (opened ? 1 : 0);
}

/** Proposed for a package: the season of its departure, or today's while it has no date. */
export const proposedSeason = (departure?: string | null): number => seasonOf(departure ?? businessDate());

export const isSeason = (season: number): boolean => season >= SEASONS.min && season <= SEASONS.max;
