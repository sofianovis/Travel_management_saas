import { PlaneLanding, PlaneTakeoff } from "lucide-react";
import { useTranslations } from "use-intl";
import type { FlightLegs } from "@/lib/api/types";
import { isolatedDay } from "@/lib/format";
import { useFlightText } from "@/lib/i18n/use-flight-text";
import { FLIGHT_DIRECTIONS } from "@/lib/umrah/flight";

/** The planes of a flight, there and back: airports by their code, day and times. */
export function FlightSummary({ flight }: { flight: FlightLegs }) {
  const t = useTranslations("umrahFlights");
  const { route, times, plane } = useFlightText();
  return (
    <dl className="grid gap-4 sm:grid-cols-2">
      {FLIGHT_DIRECTIONS.map((direction) => {
        const Icon = direction === "outbound" ? PlaneTakeoff : PlaneLanding;
        return (
          <div key={direction}>
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Icon aria-hidden className="size-3.5 rtl:-scale-x-100" /> {t(`direction.${direction}`)}
            </dt>
            {flight[direction].map((leg, index) => (
              <dd key={index} className="mt-1.5 text-sm text-gray-600">
                <p className="font-bold text-gray-900">{route([leg])}</p>
                <p>{[isolatedDay(leg.date), times(leg)].filter(Boolean).join(" · ")}</p>
                {plane(leg) && <p className="text-xs">{plane(leg)}</p>}
              </dd>
            ))}
          </div>
        );
      })}
    </dl>
  );
}
