import type { Metadata } from "next";
import { Suspense } from "react";
import { CustomersView } from "@/components/customers/CustomersView";

export const metadata: Metadata = { title: "العملاء" };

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
