"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Armchair, Moon, PlaneTakeoff, Plus, Search, Users, Wallet } from "lucide-react";
import { useTranslations } from "use-intl";
import { Pagination } from "@/components/data/Pagination";
import { StatCard } from "@/components/data/StatCard";
import { useCan } from "@/components/shell/SessionContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ChoiceButtons } from "@/components/data/ChoiceButtons";
import { FilterSelect } from "@/components/data/FilterSelect";
import { api } from "@/lib/api/client";
import { useApiAction, useUmrahPage, useUmrahSeasons, useUmrahStats, type PackageListParams } from "@/lib/api/queries";
import type { PackageSort, PackageStatus, UmrahPackage } from "@/lib/api/types";
import { PACKAGE_SORTS, PACKAGE_STATUSES } from "@/lib/api/values";
import { isolated } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { useOptions } from "@/lib/i18n/use-options";
import { oneOf, pageFrom, useLastPageFallback, useSearchText } from "@/lib/list-params";
import { seasonYears } from "@/lib/umrah/season";
import { ALL_SEASONS, useSeason, type SeasonChoice } from "@/lib/umrah/use-season";
import { PackageDeleteDialog } from "./PackageDeleteDialog";
import { PackageFormDialog, type PackageFormTarget } from "./PackageFormDialog";
import { PackageTable } from "./PackageTable";
import { UmrahBookingDialog } from "./UmrahBookingDialog";
import { UMRAH_KEYS } from "./umrah-utils";

/** Reads the table filters from the URL, so a reload or a shared link shows the same view. The season is also remembered. */
function useListParams() {
  const url = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { season, current, remember } = useSeason(url.get("season"));

  const params: PackageListParams = {
    page: pageFrom(url.get("page")),
    search: url.get("q") ?? "",
    season,
    status: oneOf(url.get("status"), PACKAGE_STATUSES, ""),
    sort: oneOf(url.get("sort"), PACKAGE_SORTS, "departure"),
    direction: oneOf(url.get("dir"), ["asc", "desc"], "desc"),
  };

  const update = (next: Partial<PackageListParams>) => {
    const p = { ...params, ...next };
    const qs = new URLSearchParams();
    // Always written, so a shared link shows this season whatever the reader's own.
    qs.set("season", p.season === "" ? ALL_SEASONS : String(p.season));
    // The other defaults are left out, to keep the address short.
    if (p.search) qs.set("q", p.search);
    if (p.status) qs.set("status", p.status);
    if (p.sort !== "departure") qs.set("sort", p.sort);
    if (p.direction !== "desc") qs.set("dir", p.direction);
    if (p.page > 1) qs.set("page", String(p.page));
    router.replace(`${pathname}?${qs}`, { scroll: false });
  };
  const chooseSeason = (next: SeasonChoice) => {
    remember(next);
    update({ season: next, page: 1 });
  };

  return { params, setParams: update, currentSeason: current, chooseSeason };
}

/** The Umrah page: numbers, filters and the paged list of packages. Each package has its own page. */
export function UmrahView() {
  const t = useTranslations("umrah");
  const common = useTranslations("common");
  const money = useMoney();
  const options = useOptions();
  const statuses: Array<{ value: PackageStatus | ""; label: string }> = [
    { value: "", label: common("all") },
    ...options("packageStatus", PACKAGE_STATUSES),
  ];
  const can = useCan();
  const manage = can("umrah.manage");
  const run = useApiAction();
  const { params, setParams, currentSeason, chooseSeason } = useListParams();
  const { data, isFetching, isPending } = useUmrahPage(params);
  const { data: stats } = useUmrahStats(params.season);
  const { data: used = [] } = useUmrahSeasons();
  const seasons = [...new Set([...used, currentSeason, ...(params.season === "" ? [] : [params.season])])].sort((a, b) => b - a);
  const seasonLabel = (season: number) => {
    const [from, to] = seasonYears(season);
    return isolated(t("season.years", { season: String(season), from: String(from), to: String(to) }));
  };
  const [searchText, setSearchText] = useSearchText(params.search, (search) => setParams({ search, page: 1 }));
  useLastPageFallback(data, params.page, (page) => setParams({ page }));

  const [formTarget, setFormTarget] = useState<PackageFormTarget | null>(null);
  const [booking, setBooking] = useState<UmrahPackage | null>(null);
  const [deleting, setDeleting] = useState<UmrahPackage | null>(null);

  /** No confirmation: "Edit" opens it again, and the message says so. */
  const closePackage = (pkg: UmrahPackage) =>
    run(() => api.patch(`/umrah/${pkg.id}`, { status: "closed" satisfies PackageStatus }), {
      success: t("closed", { name: pkg.name }),
      invalidate: UMRAH_KEYS,
    });

  const sortBy = (sort: PackageSort) => {
    const first = sort === "name" ? "asc" : "desc"; // names A→Z, latest departures first
    const same = params.sort === sort;
    setParams({ sort, direction: same ? (params.direction === "asc" ? "desc" : "asc") : first, page: 1 });
  };

  return (
    <div>
      <div className="mb-6 flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-800">
            <Moon className="text-primary" aria-hidden /> {t("title")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span aria-hidden className="text-sm font-bold text-muted-foreground">
              {t("season.label")}
            </span>
            <FilterSelect
              label={t("season.label")}
              allLabel={t("season.all")}
              value={String(params.season)}
              options={seasons.map((season) => ({ value: String(season), label: seasonLabel(season) }))}
              onChange={(value) => chooseSeason(value === "" ? "" : Number(value))}
            />
          </div>
          {manage && (
            <Button onClick={() => setFormTarget({ kind: "create" })}>
              <Plus aria-hidden /> {t("new")}
            </Button>
          )}
        </div>
      </div>

      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 md:gap-6">
        <StatCard icon={<PlaneTakeoff aria-hidden />} label={t("stats.open")} value={stats?.open} tone="bg-green-50 text-green-700" />
        <StatCard icon={<Armchair aria-hidden />} label={t("stats.freeSeats")} value={stats?.freeSeats} tone="bg-amber-50 text-amber-600" />
        <StatCard icon={<Users aria-hidden />} label={t("stats.pilgrims")} value={stats?.pilgrims} tone="bg-blue-50 text-blue-600" />
        <StatCard
          icon={<Wallet aria-hidden />}
          label={t("stats.outstanding")}
          value={stats && money(stats.outstanding)}
          tone="bg-red-50 text-red-600"
          warn
        />
      </div>

      <section className="overflow-hidden rounded-2xl border border-gray-100 bg-card shadow-sm" aria-label={t("list")}>
        <div className="flex flex-col items-center justify-between gap-4 border-b border-gray-100 bg-muted/50 p-5 md:flex-row">
          <ChoiceButtons label={t("status")} options={statuses} value={params.status} onChange={(status) => setParams({ status, page: 1 })} />
          <div className="relative w-full md:w-96">
            <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder={t("searchHint")}
              aria-label={t("search")}
              className="ps-9"
            />
          </div>
        </div>

        <PackageTable
          packages={data?.items ?? []}
          loading={isPending || isFetching}
          sort={params}
          onSort={sortBy}
          empty={
            params.season === "" ? (
              t("table.empty")
            ) : (
              <>
                <p>{t("table.emptySeason", { season: String(params.season) })}</p>
                <Button variant="link" onClick={() => setParams({ season: "", page: 1 })}>
                  {t("season.all")}
                </Button>
              </>
            )
          }
          onBook={setBooking}
          onEdit={manage ? (pkg) => setFormTarget({ kind: "edit", pkg }) : undefined}
          onClose={manage ? (pkg) => void closePackage(pkg) : undefined}
          onDelete={can("record.delete") ? setDeleting : undefined}
        />

        {data && <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPageChange={(page) => setParams({ page })} />}
      </section>

      <PackageFormDialog
        target={formTarget}
        onClose={() => setFormTarget(null)}
        // A programme saved in another season would vanish from the list: the list follows it.
        onSaved={(pkg) => params.season !== "" && pkg.season !== params.season && setParams({ season: pkg.season, page: 1 })}
      />
      <UmrahBookingDialog packageId={booking?.id ?? null} onClose={() => setBooking(null)} />
      <PackageDeleteDialog pkg={deleting} onClose={() => setDeleting(null)} />
    </div>
  );
}
