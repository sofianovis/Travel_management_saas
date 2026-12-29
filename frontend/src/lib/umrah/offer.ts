import { addDays, daysUntil } from "../format.ts";
import type { StayCity } from "../api/types";

/**
 * Dates of an offer's hotel stays and of its programme by day (phase 2,
 * piece 2, step B). The API applies the same rules and has the last word
 * (backend: umrah-offer.ts). Dates are "YYYY-MM-DD", or "" while unknown.
 */

export interface Trip {
  departure: string;
  returnDate: string;
}
export interface StayDates {
  arrival: string;
  /** Null while unknown. */
  nights: number | null;
}

/** The distance to the Haram only makes sense in the two holy cities. */
export const hasHaram = (city: StayCity) => city === "makkah" || city === "madinah";

/** The day of the hotel's check-out; "" while the arrival or the nights are unknown. */
export const stayEnd = ({ arrival, nights }: StayDates) => (arrival && nights ? addDays(arrival, nights) : "");

export type StayProblem = "beforeTrip" | "overlap" | "afterTrip";

/** The stays that contradict the trip or the stay before them. What is not known yet is skipped; a night without a hotel is fine. */
export function stayProblems(trip: Trip, stays: readonly StayDates[]): Array<{ index: number; problem: StayProblem }> {
  const problems: Array<{ index: number; problem: StayProblem }> = [];
  let previousEnd = "";
  stays.forEach((stay, index) => {
    if (!stay.arrival) return;
    const end = stayEnd(stay) || stay.arrival;
    // "YYYY-MM-DD" compares as text.
    if (trip.departure && stay.arrival < trip.departure) problems.push({ index, problem: "beforeTrip" });
    else if (stay.arrival < previousEnd) problems.push({ index, problem: "overlap" });
    else if (trip.returnDate && end > trip.returnDate) problems.push({ index, problem: "afterTrip" });
    previousEnd = end;
  });
  return problems;
}

/**
 * Arrival dates one after the other: the first hotel keeps its date (the
 * flight may land the day after), or takes the departure's; each one then
 * starts when the one before it ends. A date is kept where the nights before
 * it are unknown.
 */
export function chainedArrivals(departure: string, stays: readonly StayDates[]): string[] {
  const first = stays[0]?.arrival ?? "";
  let next = first && first >= departure ? first : departure;
  return stays.map((stay) => {
    const arrival = next || stay.arrival;
    next = stayEnd({ ...stay, arrival });
    return arrival;
  });
}

/** Days of the trip, the departure and the return included; null while one of them is unknown, or in the wrong order. */
export function tripDays({ departure, returnDate }: Trip): number | null {
  const nights = departure && returnDate ? daysUntil(returnDate, departure) : -1;
  return nights >= 0 ? nights + 1 : null;
}

/** Nights in hotels; null while those of one stay are unknown. */
export function hotelNights(stays: ReadonlyArray<Pick<StayDates, "nights">>): number | null {
  if (stays.length === 0 || stays.some((stay) => !stay.nights)) return null;
  return stays.reduce((sum, stay) => sum + (stay.nights ?? 0), 0);
}

/** The date of a day of the programme (day 1 is the departure); "" without a departure date. */
export const dateOfDay = (departure: string | null, day: number) => (departure ? addDays(departure, day - 1) : "");

/** One entry per written line, blank ones dropped. */
export const linesOf = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
