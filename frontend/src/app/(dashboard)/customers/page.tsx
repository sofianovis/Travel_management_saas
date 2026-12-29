import { Suspense } from "react";
import { CustomersView } from "@/components/customers/CustomersView";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = pageTitle("shell.nav.customers");

/**
 * The customers page. The view reads its filters from the URL
 * (useSearchParams), which needs a Suspense boundary for the page to be
 * prerendered (see Next's use-search-params docs).
 */
export default function CustomersPage() {
  return (
    <Suspense>
      <CustomersView />
    </Suspense>
  );
}
