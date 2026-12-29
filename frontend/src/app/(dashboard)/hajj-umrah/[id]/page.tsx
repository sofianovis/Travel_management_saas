import { Suspense } from "react";
import { PackageView } from "@/components/umrah/PackageView";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = pageTitle("common.titles.package");

/** One Umrah package: bookings, manifest and rooms. Suspense: the view reads its tab from the URL (useSearchParams). */
export default async function PackagePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense>
      <PackageView id={id} />
    </Suspense>
  );
}
