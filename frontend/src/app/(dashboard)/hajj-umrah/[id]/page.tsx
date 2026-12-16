import { PackageView } from "@/components/umrah/PackageView";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = pageTitle("common.titles.package");

/** One Umrah package: bookings, manifest and rooms. */
export default async function PackagePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PackageView id={id} />;
}
