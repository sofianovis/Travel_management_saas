import type { MeningitisType, Pilgrim, UmrahPackage } from "../api/types";
import { addDays } from "../format.ts";
import { groupLanding } from "./flight.ts";

/**
 * The papers of a pilgrim (phase 2, piece 4, step A): what does not suit the
 * dates of the trip. Only what is known is judged; what is missing is another
 * question. These are warnings: nothing here stops staff.
 */

/** Passport validity left at the end of the trip, the usual condition of a visa. */
const PASSPORT_DAYS = 180;

/**
 * Vaccine against meningitis (ACWY), as Saudi Arabia accepts it for the Umrah:
 * 5 years for a conjugate vaccine, 3 for a polysaccharide one or when the
 * certificate does not say, and at least 10 days before landing. Source:
 * Saudi Public Health Authority, "Health Requirements and Recommendations for
 * Travelers to Saudi Arabia for Umrah", 1447H (2026).
 */
const VACCINE_YEARS = { conjugate: 5, polysaccharide: 3 } as const satisfies Record<MeningitisType, number>;
const VACCINE_DAYS = 10;

/** How many years a vaccine is accepted; "" or null: its kind is not known. */
export const vaccineYears = (type: MeningitisType | "" | null) => (type ? VACCINE_YEARS[type] : VACCINE_YEARS.polysaccharide);

function addYears(date: string, years: number): string {
  const [year, month, day] = date.split("-").map(Number);
  // 29 February becomes the 28th in a year without one.
  const monthEnd = new Date(Date.UTC(year + years, month, 0)).getUTCDate();
  return new Date(Date.UTC(year + years, month - 1, Math.min(day, monthEnd))).toISOString().slice(0, 10);
}

/** The last day a vaccine is accepted. */
export const vaccineEnd = (date: string, type: MeningitisType | "" | null) => addYears(date, vaccineYears(type));

export type PaperWarning = {
  kind: "passportExpired" | "passportSoon" | "renewing" | "renewingBy" | "renewingLate" | "vaccineExpired" | "vaccineRecent";
  /** The trip cannot go ahead like this; otherwise something to follow. */
  serious: boolean;
};

type Papers = Pick<Pilgrim, "passportExpiry" | "passportRenewing" | "passportExpected" | "meningitisDate" | "meningitisType">;
export type PaperTrip = Pick<UmrahPackage, "departure" | "returnDate" | "flight">;

/** The day the group lands, else the day it leaves; null when neither is known. */
export const landingOf = ({ departure, flight }: Pick<UmrahPackage, "departure" | "flight">) => groupLanding(flight) || departure;

export function passportWarning(
  { passportExpiry, passportRenewing, passportExpected }: Pick<Papers, "passportExpiry" | "passportRenewing" | "passportExpected">,
  { departure, returnDate }: Pick<PaperTrip, "departure" | "returnDate">,
): PaperWarning | null {
  if (passportRenewing) {
    // The passport on file is about to be replaced: its own dates no longer matter.
    if (!passportExpected) return { kind: "renewing", serious: false };
    const late = departure !== null && passportExpected >= departure;
    return { kind: late ? "renewingLate" : "renewingBy", serious: late };
  }
  const end = returnDate ?? departure;
  if (!passportExpiry || !end || passportExpiry >= addDays(end, PASSPORT_DAYS)) return null;
  const expired = passportExpiry < end;
  return { kind: expired ? "passportExpired" : "passportSoon", serious: expired };
}

export function vaccineWarning({ meningitisDate, meningitisType }: Papers, trip: PaperTrip): PaperWarning | null {
  const landing = landingOf(trip);
  if (!meningitisDate || !landing) return null;
  if (vaccineEnd(meningitisDate, meningitisType) < landing) return { kind: "vaccineExpired", serious: true };
  return addDays(meningitisDate, VACCINE_DAYS) > landing ? { kind: "vaccineRecent", serious: true } : null;
}

/** What to tell staff about a pilgrim's papers for this trip. */
export const paperWarnings = (papers: Papers, trip: PaperTrip) =>
  [passportWarning(papers, trip), vaccineWarning(papers, trip)].filter((warning) => warning !== null);
