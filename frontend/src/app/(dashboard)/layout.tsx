import { AppShell } from "@/components/shell/AppShell";

/**
 * Every signed-in page (the URL is unchanged: route groups like
 * "(dashboard)" are not part of the path). /login and /register stay
 * outside, so they render without the shell.
 */
export default function DashboardLayout({ children }: LayoutProps<"/">) {
  return <AppShell>{children}</AppShell>;
}
