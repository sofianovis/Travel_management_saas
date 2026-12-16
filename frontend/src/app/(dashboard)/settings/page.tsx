import { Suspense } from "react";
import { SettingsView } from "@/components/settings/SettingsView";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = pageTitle("shell.nav.settings");

/**
 * The settings page. The view reads the open tab from the URL
 * (useSearchParams), which needs a Suspense boundary for the page to be
 * prerendered (see Next's use-search-params docs).
 */
export default function SettingsPage() {
  return (
    <Suspense>
      <SettingsView />
    </Suspense>
  );
}
