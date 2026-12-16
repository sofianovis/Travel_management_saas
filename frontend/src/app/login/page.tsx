import { LoginView } from "@/components/auth/LoginView";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = pageTitle("common.titles.login");

export default function Page() {
  return <LoginView />;
}
