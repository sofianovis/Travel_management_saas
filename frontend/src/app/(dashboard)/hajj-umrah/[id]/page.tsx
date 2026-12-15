import { PackageView } from "@/components/umrah/PackageView";

/** One Umrah package: bookings, manifest and rooms. */
export default async function PackagePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PackageView id={id} />;
}
