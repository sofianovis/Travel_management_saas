import { ForgotPasswordView } from "@/components/auth/ForgotPasswordView";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = pageTitle("common.titles.forgotPassword");

export default function Page() {
  return <ForgotPasswordView />;
}
