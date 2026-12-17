import { LookupsView } from "@/components/system-admin/LookupsView";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = pageTitle("common.titles.lookups");

export default function Page() {
  return <LookupsView />;
}
