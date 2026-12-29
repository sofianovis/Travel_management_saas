import { CustomerView } from "@/components/customers/CustomerView";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = pageTitle("common.titles.customer");

/** One customer: what they owe, their bookings, payments, notes and documents. */
export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Keyed: from one relative to another, nothing of the first stays open.
  return <CustomerView key={id} id={id} />;
}
