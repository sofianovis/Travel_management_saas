import { useTranslations } from "use-intl";
import type { FlightLegs } from "@/lib/api/types";
import { isolated } from "@/lib/format";
import { useFlightText } from "@/lib/i18n/use-flight-text";
import { FLIGHT_DIRECTIONS, landingDay } from "@/lib/umrah/flight";
import { GridTable } from "./parts";

/** Every plane of a flight on its own line, for the airport and for the contract. */
export function FlightTable({ flight, writeDate }: { flight: FlightLegs; writeDate: (date: string) => string }) {
  const t = useTranslations("print.umrah.flights");
  const common = useTranslations("print.umrah");
  const directions = useTranslations("umrahFlights.direction");
  const { plane } = useFlightText();
  const when = (date: string, time: string | null) => (
    <div style={{ whiteSpace: "nowrap" }}>
      {writeDate(date)}
      {time && <div>{isolated(time)}</div>}
    </div>
  );
  return (
    <GridTable
      heads={[t("direction"), t("plane"), common("departurePort"), common("arrivalPort"), t("departs"), t("lands")]}
      rows={FLIGHT_DIRECTIONS.flatMap((direction) =>
        flight[direction].map((leg, index) => ({
          key: `${direction}${index}`,
          cells: [
            directions(direction),
            plane(leg) || "—",
            isolated(leg.origin),
            isolated(leg.destination),
            when(leg.date, leg.departureTime),
            leg.arrivalTime || leg.arrivalDays > 0 ? when(landingDay(leg), leg.arrivalTime) : "—",
          ],
        })),
      )}
    />
  );
}
