"use client";

import { useState } from "react";
import Link from "next/link";
import { useTranslations } from "use-intl";
import { Activity, Building2, CheckCircle, Library, LogIn, PauseCircle, PlayCircle, ShieldOff, Trash2, XCircle } from "lucide-react";
import { PageTitle } from "@/components/shell/PageTitle";
import { CardCell, CardTable, CardTableBody, CardTableHeader, CardTableStatus, ShortCardRow } from "@/components/data/CardTable";
import { ChoiceButtons } from "@/components/data/ChoiceButtons";
import { Day } from "@/components/data/Day";
import { FilterSelect } from "@/components/data/FilterSelect";
import { RowAction, RowMenu } from "@/components/data/RowAction";
import { StatCard, StatGrid } from "@/components/data/StatCard";
import { Cell } from "@/components/form/Cell";
import { SearchInput } from "@/components/form/SearchInput";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { TableHead } from "@/components/ui/table";
import { api } from "@/lib/api/client";
import { queryKeys, useAgencies, useApiAction } from "@/lib/api/queries";
import type { AgencySummary, SessionResponse } from "@/lib/api/types";
import { PLAN_NAMES } from "@/lib/api/values";
import { useOptions } from "@/lib/i18n/use-options";
import { fold } from "@/lib/search-text";
import { startImpersonation } from "@/lib/session";
import { cn } from "cn";
import { AgencyConfirmDialog, type AgencyConfirm } from "./AgencyConfirmDialog";

const COLUMNS = 6;
const STATES = ["all", "active", "suspended"] as const;
type State = (typeof STATES)[number];
const INVALIDATE = { invalidate: [queryKeys.agencies] };

export const agencyName = (agency: AgencySummary) => agency.settings?.agencyName || agency.name;

/** Every word typed is in the agency's name, its address or an admin's name or email. */
function matches(agency: AgencySummary, search: string) {
  const text = fold([agency.name, agency.settings?.agencyName, agency.subdomain, ...agency.users.flatMap((u) => [u.name, u.email])].join(" "));
  return fold(search)
    .split(" ")
    .every((word) => text.includes(word));
}

/**
 * The platform owner's page: every agency with its plan, subscription and
 * state (the app shell keeps everyone else out). Announcements, invoices and
 * plan prices are not shown until the API really stores them.
 */
export function AgenciesView() {
  const t = useTranslations("platform");
  const page = useTranslations();
  const { data: agencies, isPending, isError } = useAgencies();
  const [confirm, setConfirm] = useState<AgencyConfirm | null>(null);
  const [search, setSearch] = useState("");
  const [state, setState] = useState<State>("all");
  const shown = agencies?.filter((a) => (state === "all" || a.isActive === (state === "active")) && matches(a, search));
  const filtered = state !== "all" || search.trim() !== "";

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <PageTitle page="platform" />
          <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        <Button asChild variant="outline" className="bg-card">
          <Link href="/system-admin/lookups">
            <Library aria-hidden /> {page("common.titles.lookups")}
          </Link>
        </Button>
      </div>

      <StatGrid columns={2} className="mb-6">
        <StatCard failed={isError} icon={<Building2 aria-hidden />} tone="bg-blue-50 text-blue-700" label={t("all")} value={agencies?.length} />
        <StatCard
          failed={isError}
          icon={<Activity aria-hidden />}
          tone="bg-green-50 text-green-700"
          label={t("active")}
          value={agencies?.filter((a) => a.isActive).length}
        />
      </StatGrid>

      <section aria-label={t("list")} className="overflow-clip rounded-2xl border border-gray-100 bg-card shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 bg-muted/50 px-3 py-3 md:px-5">
          <ChoiceButtons
            label={t("state")}
            options={STATES.map((value) => ({ value, label: t(`states.${value}`) }))}
            value={state}
            onChange={setState}
          />
          <SearchInput value={search} onChange={setSearch} label={t("search")} placeholder={t("searchHint")} className="sm:max-w-80" />
        </div>
        <p role="status" className="px-4 pt-3 text-sm text-muted-foreground md:px-5">
          {filtered && shown && t("found", { count: shown.length })}
        </p>
        <CardTable wide>
          <CardTableHeader>
            <TableHead className="ps-6">{t("columns.agency")}</TableHead>
            <TableHead>{t("columns.usage")}</TableHead>
            <TableHead>{t("columns.plan")}</TableHead>
            <TableHead>{t("columns.end")}</TableHead>
            <TableHead>{t("columns.status")}</TableHead>
            <TableHead className="text-center">{t("columns.actions")}</TableHead>
          </CardTableHeader>
          <CardTableBody short>
            {shown?.length ? (
              shown.map((agency) => <AgencyRow key={agency.id} agency={agency} onConfirm={setConfirm} />)
            ) : (
              <CardTableStatus loading={isPending} columns={COLUMNS} rows={3} failed={isError} empty={filtered ? t("noMatch") : t("empty")} />
            )}
          </CardTableBody>
        </CardTable>
      </section>

      <AgencyConfirmDialog confirm={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}

function AgencyRow({ agency, onConfirm }: { agency: AgencySummary; onConfirm: (confirm: AgencyConfirm) => void }) {
  const t = useTranslations("platform");
  const options = useOptions();
  const run = useApiAction();
  const name = agencyName(agency);
  const url = `/system-admin/agencies/${agency.id}`;
  const usage = agency._count;
  // An admin with two-step sign-in, who may have lost the phone and the recovery codes.
  const locked = agency.users.some((user) => user.twoFactorEnabledAt);
  // Money records must stay: such an agency is suspended, not deleted.
  const deletable = usage.financeTransactions === 0;

  const setPlan = (plan: string) => run(() => api.patch(`${url}/plan`, { plan }), { success: t("planSaved", { name }), ...INVALIDATE });

  const activate = () => run(() => api.patch(`${url}/status`, { isActive: true }), { success: t("activated", { name }), ...INVALIDATE });

  const enter = async () => {
    const result = await run(() => api.post<SessionResponse>(`${url}/impersonate`));
    if (!result.ok) return;
    startImpersonation(result.data);
    // A full page load: no page keeps data from the platform admin's view.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/");
  };

  return (
    <ShortCardRow
      short={{
        icon: <Building2 aria-hidden className="size-4" />,
        title: name,
        amount: <AgencyState active={agency.isActive} />,
        line: agency.users[0]?.email ?? t("noAdmin"),
        note: agency.subscriptionEnd && <Day date={agency.subscriptionEnd.slice(0, 10)} />,
      }}
    >
      <CardCell layout="title" className="ps-6 whitespace-normal">
        <p className="font-bold text-gray-900 as-cards:hidden">{name}</p>
        <p className="text-sm wrap-anywhere text-gray-600">{agency.users[0]?.email ?? t("noAdmin")}</p>
        <p className="text-xs text-gray-500">
          <span className="sr-only">{t("columns.subdomain")}: </span>
          <bdi dir="ltr">{agency.subdomain}</bdi>
        </p>
      </CardCell>
      <CardCell label={t("columns.usage")} className="text-xs whitespace-normal text-gray-600">
        <p>{t("usagePeople", { users: String(usage.users), customers: String(usage.customers) })}</p>
        <p>{t("usageWork", { bookings: String(usage.generalBookings), packages: String(usage.umrahPackages) })}</p>
      </CardCell>
      <CardCell label={t("columns.plan")}>
        <FilterSelect
          label={t("planOf", { name })}
          value={agency.plan}
          options={options("plan", PLAN_NAMES)}
          onChange={(plan) => void setPlan(plan)}
        />
      </CardCell>
      <CardCell label={t("columns.end")}>
        <SubscriptionEnd key={agency.subscriptionEnd} agency={agency} />
      </CardCell>
      <CardCell label={t("columns.status")}>
        <AgencyState active={agency.isActive} />
      </CardCell>
      <CardCell layout="actions">
        <div className="flex flex-wrap items-center gap-2 as-table:justify-center as-table:gap-1">
          {agency.isActive ? (
            <RowAction
              icon={<LogIn aria-hidden />}
              word={t("enterWord")}
              label={t("enterName", { name })}
              title={t("enter")}
              onClick={() => void enter()}
            />
          ) : (
            <RowAction
              icon={<PlayCircle aria-hidden />}
              word={t("activate")}
              label={t("activateName", { name })}
              title={t("activate")}
              onClick={() => void activate()}
            />
          )}
          {/* What stops people from working, or cannot be undone, is one press further. */}
          {(agency.isActive || locked || deletable) && (
            <RowMenu label={t("more", { name })}>
              {agency.isActive && (
                <DropdownMenuItem onSelect={() => onConfirm({ kind: "suspend", agency })}>
                  <PauseCircle aria-hidden /> {t("suspend")}
                </DropdownMenuItem>
              )}
              {locked && (
                <DropdownMenuItem onSelect={() => onConfirm({ kind: "twoFactor", agency })}>
                  <ShieldOff aria-hidden /> {t("twoFactor")}
                </DropdownMenuItem>
              )}
              {deletable && (
                <DropdownMenuItem variant="destructive" onSelect={() => onConfirm({ kind: "delete", agency })}>
                  <Trash2 aria-hidden /> {t("delete")}
                </DropdownMenuItem>
              )}
            </RowMenu>
          )}
        </div>
      </CardCell>
    </ShortCardRow>
  );
}

function AgencyState({ active }: { active: boolean }) {
  const t = useTranslations("platform");
  const Icon = active ? CheckCircle : XCircle;
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-sm font-bold", active ? "text-green-700" : "text-red-700")}>
      <Icon aria-hidden className="size-4" /> {active ? t("isActive") : t("isSuspended")}
    </span>
  );
}

/** Saved when the field is left; empty: no end. */
function SubscriptionEnd({ agency }: { agency: AgencySummary }) {
  const t = useTranslations("platform");
  const run = useApiAction();
  const name = agencyName(agency);
  return (
    <Cell
      kind="date"
      label={t("endOf", { name })}
      value={agency.subscriptionEnd?.slice(0, 10) ?? ""}
      onSave={(day) =>
        run(() => api.patch(`/system-admin/agencies/${agency.id}/subscription`, { subscriptionEnd: day || null }), {
          success: t("endSaved", { name }),
          ...INVALIDATE,
        })
      }
      className="w-36"
    />
  );
}
