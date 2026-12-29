import { ResetPasswordView } from "@/components/auth/ResetPasswordView";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = pageTitle("common.titles.resetPassword");

export default function Page() {
  return <ResetPasswordView />;
}
