"use client";

import { useTranslations } from "use-intl";
import { BranchShown } from "@/components/data/BranchShown";
import { useSessionUser } from "@/components/shell/SessionContext";
import { isAgencyAdmin, useAgencySettings } from "@/lib/api/queries";
import { businessToday } from "@/lib/format";
import { useLongDate } from "@/lib/i18n/use-long-date";
import { expiryNotices } from "@/lib/licence";
import { ExpiryNotices } from "./ExpiryNotices";
import { FirstSteps } from "./FirstSteps";
import { NextGroups } from "./NextGroups";
import { QuickEntries } from "./QuickEntries";
import { QuickTasks } from "./QuickTasks";
import { TeamDay } from "./TeamDay";
import { Totals } from "./Totals";
import { Travelling } from "./Travelling";
import { WhoToCall } from "./WhoToCall";

/**
 * The home page, "Today" (docs/TODAY.md): what to do now comes first, who to
 * call, who travels and which group is not ready; the totals come after.
 */
export function DashboardView() {
  const t = useTranslations("shell.nav");
  const inWords = useLongDate({ weekday: true });
  const { data: settings } = useAgencySettings();
  const today = businessToday();
  // Only admins renew them and change the dates.
  const notices = isAgencyAdmin(useSessionUser()) ? expiryNotices(settings, today) : [];

  return (
    <div>
      <div className="mb-4">
        <h1 className="flex flex-wrap items-baseline gap-x-3 text-2xl font-bold text-gray-900">
          <span className="max-md:sr-only">{t("dashboard")}</span> <span className="text-base font-normal text-gray-600">{inWords(today)}</span>
        </h1>
        <BranchShown shared="customers" />
      </div>

      <FirstSteps />
      <QuickEntries />
      <ExpiryNotices notices={notices} />

      <div className="@container/page">
        <div className="mb-8 grid grid-cols-1 gap-4 @3xl/page:grid-cols-2 @3xl/page:gap-6">
          <WhoToCall />
          <Travelling />
          <NextGroups />
          <QuickTasks />
        </div>
      </div>

      <TeamDay />
      <Totals />
    </div>
  );
}
