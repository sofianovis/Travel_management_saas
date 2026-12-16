import type { Metadata } from "next";
import { LoginView } from "@/components/auth/LoginView";

export const metadata: Metadata = { title: "تسجيل الدخول" };

export default function Page() {
  return <LoginView />;
}
