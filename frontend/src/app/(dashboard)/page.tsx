import type { Metadata } from "next";
import { DashboardView } from "@/components/dashboard/DashboardView";

export const metadata: Metadata = { title: "لوحة التحكم" };

export default function Page() {
  return <DashboardView />;
}
