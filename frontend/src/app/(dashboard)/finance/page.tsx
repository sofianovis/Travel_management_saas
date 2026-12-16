import type { Metadata } from "next";
import { Suspense } from "react";
import { FinanceView } from "@/components/finance/FinanceView";

export const metadata: Metadata = { title: "المالية" };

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
