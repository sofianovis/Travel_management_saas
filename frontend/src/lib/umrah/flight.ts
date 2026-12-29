import type { FlightDirection, FlightLeg, FlightLegs, ProgrammeFlight } from "../api/types";
import { addDays } from "../format.ts";

/**
 * Umrah flights (phase 2, piece 3, step A): what a form proposes and checks
 * before sending. The API applies the same rules and has the last word
 * (backend: umrah-flights.ts). Dates and times are those of each airport.
 */

export const FLIGHT_DIRECTIONS = ["outbound", "return"] as const satisfies readonly FlightDirection[];
/** A direct flight is one plane; up to three stops add one each. */
export const MAX_LEGS = 4;

/** "Houari Boumediene (ALG)" is "ALG" where room is short; an airport typed without its code stays whole. */
export const airportCode = (airport: string) => /\(([A-Z]{3})\)\s*$/.exec(airport)?.[1] ?? airport;

/** The airports of one direction, from the first to the last. */
export const routeOf = (legs: ReadonlyArray<Pick<FlightLeg, "origin" | "destination">>) =>
  legs.length === 0 ? [] : [legs[0].origin, ...legs.map((leg) => leg.destination)].map(airportCode);

export const landingDay = ({ date, arrivalDays }: Pick<FlightLeg, "date" | "arrivalDays">) => addDays(date, arrivalDays);

/** The day the group lands in Saudi Arabia, when its first hotel can start; "" without a flight. */
export const groupLanding = (flight: FlightLegs | null) => (flight ? landingDay(flight.outbound[flight.outbound.length - 1]) : "");

/** Seats left on the plane, all programmes together; null when the agency does not count them. */
export const freeOnFlight = ({ seats, taken }: Pick<ProgrammeFlight, "seats" | "taken">) => (seats === null ? null : Math.max(seats - taken, 0));

/** The trip a programme takes from its flight, as its form writes it. */
export function tripOf({ outbound, return: back }: FlightLegs) {
  const [first] = outbound;
  return {
    airline: first.airline ?? "",
    departure: first.date,
    departureTime: first.departureTime ?? "",
    departurePort: first.origin,
    arrivalPort: outbound[outbound.length - 1].destination,
    returnDate: back[0].date,
    returnTime: back[0].departureTime ?? "",
  };
}

// --- The form ---------------------------------------------------------------

/** One plane as it is typed. */
export interface TypedLeg {
  airline: string;
  number: string;
  /** After a stop, "" means the airport of the stop. */
  origin: string;
  destination: string;
  date: string;
  departureTime: string;
  arrivalTime: string;
  /** "" follows the times: landing earlier than leaving means the day after. */
  arrivalDays: string;
}
export type TypedLegs = Record<FlightDirection, TypedLeg[]>;

export const emptyLeg: TypedLeg = {
  airline: "",
  number: "",
  origin: "",
  destination: "",
  date: "",
  departureTime: "",
  arrivalTime: "",
  arrivalDays: "",
};

/** The planes of a trip typed in a programme, to start its flight from; the way back only has its date and time. */
export const legsOfTrip = (trip: ReturnType<typeof tripOf>): TypedLegs => ({
  outbound: [
    {
      ...emptyLeg,
      airline: trip.airline,
      origin: trip.departurePort,
      destination: trip.arrivalPort,
      date: trip.departure,
      departureTime: trip.departureTime,
    },
  ],
  return: [{ ...emptyLeg, airline: trip.airline, date: trip.returnDate, departureTime: trip.returnTime }],
});

/** "HH:MM" compares as text. */
export const proposedArrivalDays = ({ departureTime, arrivalTime }: Pick<TypedLeg, "departureTime" | "arrivalTime">) =>
  departureTime && arrivalTime && arrivalTime <= departureTime ? 1 : 0;

/** The planes of one direction as the API takes them. */
export const completeLegs = (legs: readonly TypedLeg[]) =>
  legs.map((leg, index) => ({
    ...leg,
    origin: leg.origin || (legs[index - 1]?.destination ?? ""),
    arrivalDays: leg.arrivalDays === "" ? proposedArrivalDays(leg) : Number(leg.arrivalDays),
  }));

/** A stop on the last plane: it now lands at an airport still to type, and a second one goes on to the destination. */
export function withStop(legs: readonly TypedLeg[]): TypedLeg[] {
  const last = legs[legs.length - 1];
  const { airline, date, destination, arrivalTime, arrivalDays } = last;
  return [
    ...legs.slice(0, -1),
    { ...last, destination: "", arrivalTime: "", arrivalDays: "" },
    { ...emptyLeg, airline, date, destination, arrivalTime, arrivalDays },
  ];
}

/** One plane less. When it was the last one, the plane before it goes to the destination. */
export function withoutLeg(legs: readonly TypedLeg[], index: number): TypedLeg[] {
  const { destination, arrivalTime, arrivalDays } = legs[index];
  const left = legs.filter((_, i) => i !== index);
  if (index !== legs.length - 1 || left.length === 0) return left;
  return [...left.slice(0, -1), { ...left[left.length - 1], destination, arrivalTime, arrivalDays }];
}

/** The same airports the other way round; dates and numbers are left to type. */
export const wayBack = (outbound: readonly TypedLeg[]): TypedLeg[] =>
  completeLegs(outbound)
    .reverse()
    .map(({ airline, origin, destination }, index) => ({ ...emptyLeg, airline, origin: index === 0 ? destination : "", destination: origin }));

export type LegProblem = "sameAirport" | "landsBefore" | "leavesBefore";

/** The planes that contradict themselves or the one before them, with the field to correct. What is not typed yet is skipped. */
export function legProblems(typed: TypedLegs) {
  const problems: Array<{ direction: FlightDirection; index: number; field: "destination" | "arrivalTime" | "date"; problem: LegProblem }> = [];
  let landed: { day: string; time: string } | null = null;
  for (const direction of FLIGHT_DIRECTIONS) {
    completeLegs(typed[direction]).forEach(({ origin, destination, date, departureTime, arrivalTime, arrivalDays }, index) => {
      if (origin && origin.toLowerCase() === destination.toLowerCase())
        problems.push({ direction, index, field: "destination", problem: "sameAirport" });
      if (arrivalDays === 0 && departureTime && arrivalTime && arrivalTime <= departureTime) {
        problems.push({ direction, index, field: "arrivalTime", problem: "landsBefore" });
      }
      if (!date) return;
      const tooSoon = landed && (date < landed.day || (date === landed.day && departureTime && landed.time && departureTime < landed.time));
      if (tooSoon) problems.push({ direction, index, field: "date", problem: "leavesBefore" });
      landed = { day: addDays(date, arrivalDays), time: arrivalTime };
    });
  }
  return problems;
}
