"use client";

import Link from "next/link";
import { FileWarning, MoonStar } from "lucide-react";
import { useTranslations } from "use-intl";
import { Day } from "@/components/data/Day";
import { useAgencySettings, useCustomerStats, useUmrahPackage, useUmrahSummary } from "@/lib/api/queries";
import type { UmrahPackageSummary } from "@/lib/api/types";
import { businessToday, daysUntil } from "@/lib/format";
import { isComplete, packageFiles } from "@/lib/umrah/documents";
import { cn } from "cn";
import { Panel, PanelStatus, useDaysAhead } from "./dashboard-utils";

/** Each one's whole file is read, to count what is missing: only the next to leave. */
const SHOWN = 3;

/** The next Umrah groups, and how many of their pilgrims' files still miss a paper. */
export function NextGroups() {
  const t = useTranslations("dashboard.groups");
  const { data, isError } = useUmrahSummary();
  const { data: customers } = useCustomerStats();
  const today = businessToday();
  const groups = data
    ?.filter((p) => p.departure !== null && p.departure >= today && p.status !== "draft")
    .sort((a, b) => (a.departure ?? "").localeCompare(b.departure ?? ""))
    .slice(0, SHOWN);
  const ending = customers?.passportsExpiring ?? 0;
  return (
    <Panel title={t("title")} icon={MoonStar} tone="text-blue-700">
      <PanelStatus query={{ data: groups, isError }} empty={t("empty")} />
      <ul className="divide-y divide-gray-100">
        {groups?.map((group) => (
          <GroupLine key={group.id} group={group} />
        ))}
      </ul>
      {ending > 0 && (
        <Link
          href="/customers?passport=ending"
          className="mt-auto flex items-center gap-2 rounded-xl bg-orange-50 p-3 text-sm font-medium text-orange-900 hover:bg-orange-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <FileWarning aria-hidden className="size-5 shrink-0" /> {t("passports", { count: ending })}
        </Link>
      )}
    </Panel>
  );
}

function GroupLine({ group }: { group: UmrahPackageSummary }) {
  const t = useTranslations("dashboard.groups");
  const ahead = useDaysAhead();
  const { data: settings } = useAgencySettings();
  const { data: pkg } = useUmrahPackage(group.id);
  // Nothing is said when the agency asks for no paper, nor for a group still empty.
  const files = pkg && settings ? [...packageFiles(pkg, settings.pilgrimDocuments).values()] : [];
  const missing = files.filter((checks) => !isComplete(checks)).length;
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3 text-sm">
      <div className="min-w-40 flex-1">
        <Link href={`/hajj-umrah/${group.id}`} className="font-bold text-gray-900 hover:underline">
          {group.name}
        </Link>
        <p className="text-gray-600">
          <Day date={group.departure} /> · {ahead(daysUntil(group.departure ?? businessToday()))}
        </p>
        <p className="text-xs text-gray-500">{t("seats", { booked: group.booked, capacity: group.capacity })}</p>
      </div>
      {files.length > 0 && (
        <span className={cn("rounded-full px-3 py-1 text-xs font-bold", missing ? "bg-orange-50 text-orange-800" : "bg-green-50 text-green-700")}>
          {missing ? t("missing", { count: missing }) : t("complete")}
        </span>
      )}
    </li>
  );
}
