import type { DateOnly, FollowUpStep, Pilgrim, PilgrimStep, UmrahPackage } from "../api/types";
import { addDays } from "../format.ts";
import { landingOf } from "./papers.ts";

/**
 * The follow-up of a pilgrim (phase 2, piece 5): ONPO, insurance, Nusuk and
 * visa, each agency following those it chooses (settings). Nothing here stops
 * staff.
 */

const NOT_STARTED: PilgrimStep = { state: "todo", number: null, date: null, by: null };
export const stepOf = (pilgrim: Pick<Pilgrim, "steps">, step: FollowUpStep): PilgrimStep => pilgrim.steps[step] ?? NOT_STARTED;

/** How many are not through a step yet: to do, sent or refused. */
export const waitingFor = (pilgrims: ReadonlyArray<Pick<Pilgrim, "steps">>, step: FollowUpStep) =>
  pilgrims.filter((pilgrim) => stepOf(pilgrim, step).state !== "done").length;

/**
 * Days between the issue of an Umrah visa and the entry. Reported by the Saudi
 * and Gulf press since 30 October 2025 (Saudi Gazette, Gulf News); the
 * ministry's own text was not found, so this only warns.
 */
export const VISA_DAYS = 30;

type VisaTrip = Pick<UmrahPackage, "departure" | "flight">;

/** The first day a visa can be issued and still be good when the group lands; null when that day is not known. */
export function earliestVisa(trip: VisaTrip): DateOnly | null {
  const landing = landingOf(trip);
  return landing ? addDays(landing, -VISA_DAYS) : null;
}

/** Issued so early that it ends before the group lands. */
export function visaEndsTooSoon(pilgrim: Pick<Pilgrim, "steps">, trip: VisaTrip): boolean {
  const { state, date } = stepOf(pilgrim, "visa");
  const earliest = earliestVisa(trip);
  return state === "done" && date !== null && earliest !== null && date < earliest;
}
