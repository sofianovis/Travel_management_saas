import type { Metadata } from "next";
import { LookupsView } from "@/components/system-admin/LookupsView";

export const metadata: Metadata = { title: "البيانات المرجعية" };

export default function Page() {
  return <LookupsView />;
}
