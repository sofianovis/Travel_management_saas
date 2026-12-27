import { useTranslations } from "use-intl";
import type { FlightLeg, FlightLegs } from "@/lib/api/types";
import { isolated, isolatedDay } from "@/lib/format";
import { routeOf } from "@/lib/umrah/flight";

/** "TK 109" is never cut at the end of a line. */
const flightNumber = (number: string) => isolated(number.replaceAll(" ", "\u00a0"));

/** How flights are written on screen and on paper, in the reading direction of the page. */
export function useFlightText() {
  const t = useTranslations("umrahFlights");
  const towards = (parts: string[]) => parts.map(isolated).join(` ${t("arrow")} `);

  /** "ALG → IST → JED". */
  const route = (legs: ReadonlyArray<Pick<FlightLeg, "origin" | "destination">>) => towards(routeOf(legs));

  /** The same for one plane, with the airports' full names. */
  const journey = ({ origin, destination }: Pick<FlightLeg, "origin" | "destination">) => towards([origin, destination]);

  /** "04:10 (+1)": the days after the departure are said, as on a ticket. */
  const landing = ({ arrivalTime, arrivalDays }: Pick<FlightLeg, "arrivalTime" | "arrivalDays">) =>
    [arrivalTime && isolated(arrivalTime), arrivalDays > 0 && `(${isolated(`+${arrivalDays}`)})`].filter(Boolean).join(" ");

  /** "21:30 → 04:10 (+1)"; "" while no time is known. */
  const times = (leg: FlightLeg) => {
    const lands = leg.arrivalTime ? landing(leg) : "";
    if (!leg.departureTime) return lands && t("lands", { time: lands });
    return lands ? `${isolated(leg.departureTime)} ${t("arrow")} ${lands}` : isolated(leg.departureTime);
  };

  /** "Air Algérie AH 5480". */
  const plane = ({ airline, number }: Pick<FlightLeg, "airline" | "number">) =>
    [airline && isolated(airline), number && flightNumber(number)].filter(Boolean).join(" ");

  /** Every flight number, each once: "AH 5480 / AH 5481". */
  const numbers = ({ outbound, return: back }: FlightLegs) =>
    [...new Set([...outbound, ...back].map((leg) => leg.number).filter((number): number is string => Boolean(number)))].map(flightNumber).join(" / ");

  /** Names a flight in a list or a message: its day, its route and its first number. */
  const name = ({ outbound }: Pick<FlightLegs, "outbound">) =>
    [isolatedDay(outbound[0].date), route(outbound), outbound[0].number && flightNumber(outbound[0].number)].filter(Boolean).join(" · ");

  return { route, journey, times, plane, numbers, name };
}
