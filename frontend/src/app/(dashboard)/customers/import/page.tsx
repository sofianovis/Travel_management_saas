import { Suspense } from "react";
import { ImportView } from "@/components/customers/import/ImportView";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = pageTitle("common.titles.imports");

/** Many customers at once. Suspense: the view reads its tab from the URL (useSearchParams). */
export default function ImportPage() {
  return (
    <Suspense>
      <ImportView />
    </Suspense>
  );
}
