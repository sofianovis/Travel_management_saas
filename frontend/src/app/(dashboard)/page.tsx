import { DashboardView } from "@/components/dashboard/DashboardView";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = pageTitle("shell.nav.dashboard");

export default function Page() {
  return <DashboardView />;
}
