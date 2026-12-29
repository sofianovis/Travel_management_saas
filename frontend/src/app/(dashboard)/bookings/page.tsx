import { Suspense } from "react";
import { BookingsView } from "@/components/bookings/BookingsView";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = pageTitle("shell.nav.bookings");

/**
 * The bookings page. The view reads its filters from the URL
 * (useSearchParams), which needs a Suspense boundary for the page to be
 * prerendered (see Next's use-search-params docs).
 */
export default function BookingsPage() {
  return (
    <Suspense>
      <BookingsView />
    </Suspense>
  );
}
