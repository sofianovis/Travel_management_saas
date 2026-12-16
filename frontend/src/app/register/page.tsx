import type { Metadata } from "next";
import { RegisterView } from "@/components/auth/RegisterView";

export const metadata: Metadata = { title: "تسجيل وكالة جديدة" };

export default function Page() {
  return <RegisterView />;
}
