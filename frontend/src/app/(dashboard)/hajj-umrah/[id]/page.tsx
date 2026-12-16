import type { Metadata } from "next";
import { PackageView } from "@/components/umrah/PackageView";

export const metadata: Metadata = { title: "برنامج عمرة" };

/** One Umrah package: bookings, manifest and rooms. */
export default async function PackagePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PackageView id={id} />;
}
