import { z } from "zod";
import type { FlightLeg, UmrahFlight } from "@/lib/api/types";
import { tr } from "@/lib/i18n/browser";
import { completeLegs, emptyLeg, legProblems, proposedArrivalDays, type TypedLeg } from "@/lib/umrah/flight";
import { optionalDate, optionalText, requiredText, wholeText } from "./fields";

/** The API's limits (backend: umrah-flight.dto.ts). */
const FLIGHT_SEATS = { min: 1, max: 1000 };
export const ARRIVAL_DAYS = ["0", "1", "2"] as const;

const required = (label: () => string) => ({ error: () => tr("validation.required", { label: label() }) });

const legSchema = z.object({
  airline: optionalText(100),
  number: optionalText(20),
  origin: optionalText(200),
  destination: requiredText(() => tr("umrahFlights.form.destination"), { max: 200 }),
  date: optionalDate.refine(
    (value) => value !== "",
    required(() => tr("umrahFlights.form.date")),
  ),
  departureTime: z.string(),
  arrivalTime: z.string(),
  arrivalDays: z.enum(["", ...ARRIVAL_DAYS]),
});

/** One direction. After a stop, an empty origin is the airport of the stop. */
const legsSchema = z
  .array(legSchema)
  .min(1)
  .refine((legs) => legs[0]?.origin !== "", { path: [0, "origin"], ...required(() => tr("umrahFlights.form.origin")) });

/** The flight form; mirrors the API's UmrahFlightDto. */
export const flightSchema = z
  .object({
    outbound: legsSchema,
    return: legsSchema,
    seats: wholeText(FLIGHT_SEATS, () => tr("umrahFlights.rules.seats", { max: String(FLIGHT_SEATS.max) }), { optional: true }),
    notes: optionalText(500),
  })
  .superRefine((flight, ctx) => {
    for (const { direction, index, field, problem } of legProblems(flight)) {
      ctx.addIssue({ code: "custom", path: [direction, index, field], message: tr(`umrahFlights.rules.${problem}`) });
    }
  });
export type FlightFormValues = z.input<typeof flightSchema>;

export const emptyFlight: FlightFormValues = { outbound: [emptyLeg], return: [emptyLeg], seats: "", notes: "" } as FlightFormValues;

const typedLeg = (leg: FlightLeg, previous?: FlightLeg): TypedLeg => {
  const typed = {
    airline: leg.airline ?? "",
    number: leg.number ?? "",
    origin: leg.origin === previous?.destination ? "" : leg.origin,
    destination: leg.destination,
    date: leg.date,
    departureTime: leg.departureTime ?? "",
    arrivalTime: leg.arrivalTime ?? "",
  };
  return { ...typed, arrivalDays: leg.arrivalDays === proposedArrivalDays(typed) ? "" : String(leg.arrivalDays) };
};

export const toFlightFormValues = (flight: UmrahFlight) =>
  ({
    outbound: flight.outbound.map((leg, index) => typedLeg(leg, flight.outbound[index - 1])),
    return: flight.return.map((leg, index) => typedLeg(leg, flight.return[index - 1])),
    seats: flight.seats === null ? "" : String(flight.seats),
    notes: flight.notes ?? "",
  }) as FlightFormValues;

/** The request body; the API turns "" into null. */
export const toFlightPayload = ({ outbound, return: back, seats, notes }: z.output<typeof flightSchema>) => ({
  outbound: completeLegs(outbound),
  return: completeLegs(back),
  seats,
  notes,
});
