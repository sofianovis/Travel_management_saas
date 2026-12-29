import { ProfitsView } from "@/components/finance/ProfitsView";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = pageTitle("common.titles.profits");

/** Finance > Profits: the profit report (phase 1, piece 4). */
export default function ProfitsPage() {
  return <ProfitsView />;
}
