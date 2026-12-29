import { Suspense } from "react";
import { UmrahView } from "@/components/umrah/UmrahView";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = pageTitle("shell.nav.umrah");

/** The Umrah packages. Suspense: the view reads its filters from the URL (useSearchParams). */
export default function UmrahPage() {
  return (
    <Suspense>
      <UmrahView />
    </Suspense>
  );
}
