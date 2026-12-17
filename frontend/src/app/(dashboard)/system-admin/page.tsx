import { AgenciesView } from "@/components/system-admin/AgenciesView";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = pageTitle("shell.nav.platform");

export default function Page() {
  return <AgenciesView />;
}
