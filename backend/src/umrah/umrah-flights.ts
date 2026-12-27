import { dayFirst, dayOf } from '../common/dates.js';
import { say } from '../common/i18n/language.js';
import type { FLIGHT_DIRECTIONS } from './dto/umrah-flight.dto.js';

/**
 * Umrah flights (phase 2, piece 3, step A): what their dates must respect,
 * what a programme takes from them, and the seats they leave. Pure functions,
 * tested on their own (umrah-flights.spec.ts).
 */

export type FlightDirection = (typeof FLIGHT_DIRECTIONS)[number];

/** One plane. Dates and times are those of the airport they are about. */
export interface FlightLeg {
  airline?: string | null;
  number?: string | null;
  origin: string;
  destination: string;
  date: Date;
  departureTime?: string | null;
  arrivalTime?: string | null;
  arrivalDays?: number;
}
export type FlightLegs<Leg = FlightLeg> = Record<FlightDirection, Leg[]>;

const DAY = 86_400_000;

// ---------------------------------------------------------------------------
// Dates

interface Moment {
  day: number;
  time: string | null;
}
const leaves = ({ date, departureTime }: FlightLeg): Moment => ({ day: date.getTime(), time: departureTime ?? null });
const lands = ({ date, arrivalTime, arrivalDays = 0 }: FlightLeg): Moment => ({ day: date.getTime() + arrivalDays * DAY, time: arrivalTime ?? null });

/** Two moments at one airport. On the same day, only known times ("HH:MM", which compare as text) can contradict each other. */
const isBefore = (a: Moment, b: Moment) => a.day < b.day || (a.day === b.day && a.time !== null && b.time !== null && a.time < b.time);

const sameAirport = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

const legName = (direction: FlightDirection, index: number, count: number) => {
  const name = direction === 'outbound' ? say('الذهاب', 'Aller') : say('العودة', 'Retour');
  return count === 1 ? name : say(`${name} (الرحلة ${index + 1})`, `${name} (vol ${index + 1})`);
};

/**
 * Says which plane contradicts itself or the one before it; null when all is
 * well. Local times are compared: no flight to or from Saudi Arabia is shorter
 * than the difference between two time zones.
 */
export function flightProblem(legs: FlightLegs): string | null {
  let previous: FlightLeg | null = null;
  for (const direction of ['outbound', 'return'] as const) {
    for (const [index, leg] of legs[direction].entries()) {
      const name = () => legName(direction, index, legs[direction].length);
      if (sameAirport(leg.origin, leg.destination)) {
        return say(`${name()}: مطار الوصول هو نفسه مطار الإقلاع`, `${name()} : l’aéroport d’arrivée est celui de départ`);
      }
      const landing = lands(leg);
      if (isBefore(landing, leaves(leg)) || (!leg.arrivalDays && leg.arrivalTime && leg.arrivalTime === leg.departureTime)) {
        return say(`${name()}: الوصول قبل الإقلاع`, `${name()} : l’arrivée est avant le départ`);
      }
      if (previous && isBefore(leaves(leg), lands(previous))) {
        return say(`${name()}: الإقلاع قبل وصول الرحلة السابقة`, `${name()} : le départ est avant l’arrivée du vol précédent`);
      }
      previous = leg;
    }
  }
  return null;
}

/**
 * The trip of the programmes that take this flight: from the day the group
 * leaves to the day it leaves Saudi Arabia, which hotel nights are counted to.
 */
export function tripOf({ outbound, return: back }: FlightLegs) {
  const [first] = outbound;
  return {
    airline: first.airline ?? null,
    departure: first.date,
    departureTime: first.departureTime ?? null,
    departurePort: first.origin,
    arrivalPort: outbound.at(-1)!.destination,
    returnDate: back[0].date,
    returnTime: back[0].departureTime ?? null,
  };
}

/** One direction in a line, for the activity log: "AH 5480 Algiers - Jeddah 20/02/2027 21:30-04:10 +1". */
export const legsInWords = (legs: FlightLeg[]): string =>
  legs
    .map(({ airline, number, origin, destination, date, departureTime, arrivalTime, arrivalDays }) =>
      [
        airline,
        number,
        `${origin} - ${destination}`,
        dayFirst(dayOf(date)),
        [departureTime, arrivalTime].filter(Boolean).join('-'),
        arrivalDays ? `+${arrivalDays}` : '',
      ].filter(Boolean).join(' '),
    )
    .join(' / ');

// ---------------------------------------------------------------------------
// Seats

/** `seats`: null when the agency does not count them. `taken`: over every programme on the flight. */
export interface FlightSeats {
  id: string;
  seats: number | null;
  taken: number;
}
export interface ProgrammeSeats {
  capacity: number;
  booked: number;
  flight: FlightSeats | null;
}

/** Seats left on the plane, never below zero; null when they are not counted. */
export const freeOnFlight = (flight: Pick<FlightSeats, 'seats' | 'taken'> | null): number | null =>
  flight && flight.seats !== null ? Math.max(flight.seats - flight.taken, 0) : null;

const freeInProgramme = ({ capacity, booked }: ProgrammeSeats) => Math.max(capacity - booked, 0);

/** Seats a programme can still sell: its own, as long as the plane has as many. */
export const freeSeats = (programme: ProgrammeSeats): number => Math.min(freeInProgramme(programme), freeOnFlight(programme.flight) ?? Infinity);

/** Seats several programmes can still sell together: those of a plane they share count once. */
export function totalFreeSeats(programmes: readonly ProgrammeSeats[]): number {
  const byFlight = new Map<string, { own: number; onFlight: number }>();
  let total = 0;
  for (const programme of programmes) {
    const own = freeInProgramme(programme);
    const onFlight = freeOnFlight(programme.flight);
    if (programme.flight === null || onFlight === null) total += own;
    else byFlight.set(programme.flight.id, { own: (byFlight.get(programme.flight.id)?.own ?? 0) + own, onFlight });
  }
  for (const { own, onFlight } of byFlight.values()) total += Math.min(own, onFlight);
  return total;
}
