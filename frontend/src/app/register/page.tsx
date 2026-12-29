import { RegisterView } from "@/components/auth/RegisterView";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = pageTitle("common.titles.register");

export default function Page() {
  return <RegisterView />;
}
