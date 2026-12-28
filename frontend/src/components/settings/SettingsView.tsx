"use client";

import { useSearchParams } from "next/navigation";
import { useTranslations } from "use-intl";
import { Building2, History, KeyRound, Settings, Store, Users } from "lucide-react";
import { useCan, useSessionUser } from "@/components/shell/SessionContext";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { isAgencyAdmin } from "@/lib/api/queries";
import { oneOf, replaceQuery } from "@/lib/list-params";
import { AccountPanel } from "./AccountPanel";
import { ActivityPanel } from "./ActivityPanel";
import { AgencyPanel } from "./AgencyPanel";
import { BranchesPanel } from "./BranchesPanel";
import { StaffPanel } from "./StaffPanel";

const TABS = ["agency", "branches", "staff", "activity", "account"] as const;

/**
 * The settings page. Admins manage the agency, its branches and staff, and
 * read the activity log; everyone else has their own account, and the
 * activity log of their branch when given the right to read it.
 */
export function SettingsView() {
  const admin = isAgencyAdmin(useSessionUser());
  return admin ? <AdminSettings /> : <OwnAccount />;
}

function OwnAccount() {
  const t = useTranslations("settings.tabs");
  const activity = useCan()("activity.read");
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-800">
        <KeyRound className="text-gray-500" aria-hidden /> {t("account")}
      </h1>
      <AccountPanel />
      {/* Staff cannot list accounts: no filter by person. The API keeps them to their branch. */}
      {activity && <ActivityPanel people={false} />}
    </div>
  );
}

/** The open tab is in the URL, so a reload or a shared link shows the same one. */
function AdminSettings() {
  const t = useTranslations("settings");
  const tab = oneOf(useSearchParams().get("tab"), TABS, "agency");

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-800 max-md:sr-only">
          <Settings className="text-gray-500" aria-hidden /> {t("title")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      <Tabs value={tab} onValueChange={(next) => replaceQuery(next === "agency" ? {} : { tab: next })}>
        <TabsList variant="line" className="mb-4 w-full justify-start gap-1 flex-wrap group-data-horizontal/tabs:h-auto" aria-label={t("sections")}>
          <TabsTrigger value="agency" className="flex-none px-3 py-2">
            <Building2 aria-hidden /> {t("tabs.agency")}
          </TabsTrigger>
          <TabsTrigger value="branches" className="flex-none px-3 py-2">
            <Store aria-hidden /> {t("tabs.branches")}
          </TabsTrigger>
          <TabsTrigger value="staff" className="flex-none px-3 py-2">
            <Users aria-hidden /> {t("tabs.staff")}
          </TabsTrigger>
          <TabsTrigger value="activity" className="flex-none px-3 py-2">
            <History aria-hidden /> {t("tabs.activity")}
          </TabsTrigger>
          <TabsTrigger value="account" className="flex-none px-3 py-2">
            <KeyRound aria-hidden /> {t("tabs.account")}
          </TabsTrigger>
        </TabsList>

        {/* Stays mounted, so changing tabs does not lose what was typed. */}
        <TabsContent value="agency" forceMount className="data-[state=inactive]:hidden">
          <AgencyPanel />
        </TabsContent>
        <TabsContent value="branches">
          <BranchesPanel />
        </TabsContent>
        <TabsContent value="staff">
          <StaffPanel />
        </TabsContent>
        <TabsContent value="activity">
          <ActivityPanel />
        </TabsContent>
        <TabsContent value="account">
          <AccountPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}
