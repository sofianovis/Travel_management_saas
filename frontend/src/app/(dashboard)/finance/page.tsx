import { Suspense } from "react";
import { FinanceView } from "@/components/finance/FinanceView";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = pageTitle("shell.nav.finance");

/**
 * The finance page. The view reads its filters from the URL
 * (useSearchParams), which needs a Suspense boundary for the page to be
 * prerendered (see Next's use-search-params docs).
 */
export default function FinancePage() {
  return (
    <Suspense>
      <FinanceView />
    </Suspense>
  );
}
