import type { Metadata } from "next";
import { AgenciesView } from "@/components/system-admin/AgenciesView";

export const metadata: Metadata = { title: "إدارة المنصة" };

export default function Page() {
  return <AgenciesView />;
}
