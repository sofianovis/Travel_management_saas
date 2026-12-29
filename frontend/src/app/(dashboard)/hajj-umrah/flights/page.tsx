import { Suspense } from "react";
import { FlightsView } from "@/components/umrah/flights/FlightsView";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = pageTitle("umrahFlights.title");

/** The flights Umrah programmes travel on. Suspense: the view reads its season from the URL (useSearchParams). */
export default function FlightsPage() {
  return (
    <Suspense>
      <FlightsView />
    </Suspense>
  );
}
