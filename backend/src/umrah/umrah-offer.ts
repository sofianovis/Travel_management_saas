import { endsBeforeStart } from '../common/dates.js';
import { say } from '../common/i18n/language.js';
import type { STAY_CITIES } from './dto/umrah.dto.js';

/**
 * Dates of an offer's hotel stays and of its day by day programme (phase 2,
 * piece 2, step B). Pure functions, tested on their own (umrah-offer.spec.ts).
 *
 * A date or a number of nights not known yet is skipped: an offer is prepared
 * little by little. Nights without a hotel are accepted too (a night in the
 * plane or on the road); only what contradicts the trip is refused.
 */

interface Trip {
  departure?: Date | null;
  returnDate?: Date | null;
}
interface StayDates {
  arrival?: Date | null;
  nights?: number | null;
}

const DAY = 86_400_000;

/** The distance to the Haram is only meaningful in the two holy cities. */
const HARAM_CITIES: ReadonlyArray<(typeof STAY_CITIES)[number]> = ['makkah', 'madinah'];
export const hasHaram = (city: string): boolean => (HARAM_CITIES as readonly string[]).includes(city);

/** Days from the departure to the return, both counted; null while one of them is unknown. */
export const tripDays = ({ departure, returnDate }: Trip): number | null =>
  departure && returnDate ? Math.round((returnDate.getTime() - departure.getTime()) / DAY) + 1 : null;

/** Says which stay contradicts the trip or the stay before it; null when they all fit. */
export function stayProblem(trip: Trip, stays: readonly StayDates[]): string | null {
  let previousEnd: Date | null = null;
  for (const [index, { arrival, nights }] of stays.entries()) {
    if (!arrival) continue;
    const n = index + 1;
    const end = new Date(arrival.getTime() + (nights ?? 0) * DAY);
    if (endsBeforeStart(trip.departure, arrival)) {
      return say(`الفندق ${n}: الوصول قبل تاريخ الذهاب`, `Hôtel ${n} : l’arrivée est avant la date de départ`);
    }
    if (endsBeforeStart(previousEnd, arrival)) {
      return say(`الفندق ${n}: الوصول قبل نهاية الإقامة السابقة`, `Hôtel ${n} : l’arrivée est avant la fin du séjour précédent`);
    }
    if (endsBeforeStart(end, trip.returnDate)) {
      return say(`الفندق ${n}: الإقامة تنتهي بعد تاريخ العودة`, `Hôtel ${n} : le séjour se termine après la date de retour`);
    }
    previousEnd = end;
  }
  return null;
}

/** Says which day of the programme comes after the return; null when they all fit. */
export function dayProblem(trip: Trip, days: ReadonlyArray<{ day: number }>): string | null {
  const length = tripDays(trip);
  const last = Math.max(0, ...days.map(({ day }) => day));
  if (length === null || last <= length) return null;
  return say(
    `اليوم ${last} بعد تاريخ العودة: عدد أيام الرحلة ${length}`,
    `Le jour ${last} est après le retour : le voyage compte ${length} jours`,
  );
}
