import { Suspense } from "react";
import { UmrahView } from "@/components/umrah/UmrahView";

/** The Umrah packages. Suspense: the view reads its filters from the URL (useSearchParams). */
export default function UmrahPage() {
  return (
    <Suspense>
      <UmrahView />
    </Suspense>
  );
}
