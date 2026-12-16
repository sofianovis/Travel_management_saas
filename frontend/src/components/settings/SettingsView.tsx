"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Building2, History, KeyRound, Settings, Store, Users } from "lucide-react";
import { useSessionUser } from "@/components/shell/SessionContext";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { isAgencyAdmin } from "@/lib/api/queries";
import { oneOf } from "@/lib/list-params";
import { AccountPanel } from "./AccountPanel";
import { ActivityPanel } from "./ActivityPanel";
import { AgencyPanel } from "./AgencyPanel";
import { BranchesPanel } from "./BranchesPanel";
import { StaffPanel } from "./StaffPanel";

const TABS = ["agency", "branches", "staff", "activity", "account"] as const;

/**
 * The settings page. Admins manage the agency, its branches and staff, and
 * read the activity log; everyone else only has their own account.
 */
export function SettingsView() {
  const admin = isAgencyAdmin(useSessionUser());
  return admin ? <AdminSettings /> : <OwnAccount />;
}

function OwnAccount() {
  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="mb-6 flex items-center gap-2 text-2xl font-bold text-gray-800">
        <KeyRound className="text-primary" aria-hidden /> حسابي
      </h1>
      <AccountPanel />
    </div>
  );
}

/** The open tab is in the URL, so a reload or a shared link shows the same one. */
function AdminSettings() {
  const router = useRouter();
  const pathname = usePathname();
  const tab = oneOf(useSearchParams().get("tab"), TABS, "agency");

  // On a phone the tabs scroll sideways: a link to a later tab must show it.
  const tabList = useRef<HTMLDivElement>(null);
  useEffect(() => {
    tabList.current?.querySelector('[data-state="active"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [tab]);

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-800">
          <Settings className="text-primary" aria-hidden /> الإعدادات
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">بيانات الوكالة وفروعها وحسابات الموظفين وسجل النشاطات.</p>
      </div>

      <Tabs value={tab} onValueChange={(next) => router.replace(next === "agency" ? pathname : `${pathname}?tab=${next}`, { scroll: false })}>
        <TabsList
          ref={tabList}
          variant="line"
          className="mb-4 w-full justify-start gap-1 overflow-x-auto overflow-y-hidden pb-1.5 group-data-horizontal/tabs:h-auto"
          aria-label="أقسام الإعدادات"
        >
          <TabsTrigger value="agency" className="flex-none px-3 py-2">
            <Building2 aria-hidden /> بيانات الوكالة
          </TabsTrigger>
          <TabsTrigger value="branches" className="flex-none px-3 py-2">
            <Store aria-hidden /> الفروع
          </TabsTrigger>
          <TabsTrigger value="staff" className="flex-none px-3 py-2">
            <Users aria-hidden /> الموظفون
          </TabsTrigger>
          <TabsTrigger value="activity" className="flex-none px-3 py-2">
            <History aria-hidden /> سجل النشاطات
          </TabsTrigger>
          <TabsTrigger value="account" className="flex-none px-3 py-2">
            <KeyRound aria-hidden /> حسابي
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
