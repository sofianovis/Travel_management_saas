"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Armchair, PlaneTakeoff, Plus, Users, Wallet } from "lucide-react";
import { PageTitle } from "@/components/shell/PageTitle";
import { useTranslations } from "use-intl";
import { ListFilters } from "@/components/data/ListFilters";
import { MoreMenu } from "@/components/data/MoreMenu";
import { NothingYet } from "@/components/data/NothingYet";
import { Pagination } from "@/components/data/Pagination";
import { StatStrip } from "@/components/data/StatStrip";
import { useListTop } from "@/components/data/use-list-top";
import { StatCard, StatGrid } from "@/components/data/StatCard";
import { useCan } from "@/components/shell/SessionContext";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { ChoiceButtons } from "@/components/data/ChoiceButtons";
import { SearchInput } from "@/components/form/SearchInput";
import { useApiAction, useUmrahPage, useUmrahStats, type PackageListParams } from "@/lib/api/queries";
import type { PackageStatus, UmrahPackage } from "@/lib/api/types";
import { PACKAGE_SORTS, PACKAGE_STATUSES } from "@/lib/api/values";
import { useMoney } from "@/lib/i18n/use-money";
import { useOptions } from "@/lib/i18n/use-options";
import { isPastEnd, oneOf, pageFrom, replaceQuery, useLastPageFallback, useSearchText } from "@/lib/list-params";
import { editOf } from "@/lib/saving/edit";
import { seasonParam, useSeason, type SeasonChoice } from "@/lib/umrah/use-season";
import { PackageDeleteDialog } from "./PackageDeleteDialog";
import { PackageFormDialog, type PackageFormTarget } from "./PackageFormDialog";
import { PackageSortChoice, PackageTable, sortedBy, type PackageColumn } from "./PackageTable";
import { SeasonFilter } from "./SeasonFilter";
import { UmrahBookingDialog } from "./UmrahBookingDialog";
import { UMRAH_KEYS, flightsHref } from "./umrah-utils";
import { usePackageFieldNames } from "./use-package-field-names";

/** Reads the table filters from the URL, so a reload or a shared link shows the same view. The season is also remembered. */
function useListParams() {
  const url = useSearchParams();
  const { season, current, remember } = useSeason(url.get("season"));
  const sort = oneOf(url.get("sort"), PACKAGE_SORTS, "next");

  const params: PackageListParams = {
    page: pageFrom(url.get("page")),
    search: url.get("q") ?? "",
    season,
    status: oneOf(url.get("status"), PACKAGE_STATUSES, ""),
    sort,
    // "The next departure first" has no direction.
    direction: sort === "next" ? "asc" : oneOf(url.get("dir"), ["asc", "desc"], "desc"),
  };

  const update = (next: Partial<PackageListParams>) => {
    const p = { ...params, ...next };
    const qs = new URLSearchParams();
    // Always written, so a shared link shows this season whatever the reader's own.
    qs.set("season", seasonParam(p.season));
    // The other defaults are left out, to keep the address short.
    if (p.search) qs.set("q", p.search);
    if (p.status) qs.set("status", p.status);
    if (p.sort !== "next") {
      qs.set("sort", p.sort);
      if (p.direction !== "desc") qs.set("dir", p.direction);
    }
    if (p.page > 1) qs.set("page", String(p.page));
    replaceQuery(qs);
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
  const flights = useTranslations("umrahFlights");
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
  const names = usePackageFieldNames();
  const { params, setParams, currentSeason, chooseSeason } = useListParams();
  const { data, isFetching, isPending, isError } = useUmrahPage(params);
  const { data: stats, isError: statsFailed } = useUmrahStats(params.season);
  const [section, toTop] = useListTop();
  /** Shows something else in the list, from its first row. */
  const show = (next: Partial<PackageListParams>) => {
    setParams(next);
    toTop();
  };
  const [searchText, setSearchText] = useSearchText(params.search, (search) => show({ search, page: 1 }));
  useLastPageFallback(data, params.page, (page) => setParams({ page }));

  const [formTarget, setFormTarget] = useState<PackageFormTarget | null>(null);
  const [booking, setBooking] = useState<UmrahPackage | null>(null);
  const [deleting, setDeleting] = useState<UmrahPackage | null>(null);

  /** No confirmation: "Edit" opens it again, and the message says so. */
  const closePackage = (pkg: UmrahPackage) =>
    run((save) => save.edit(`/umrah/${pkg.id}`, editOf({ status: pkg.status }, { status: "closed" satisfies PackageStatus }, pkg), names), {
      inWindow: false,
      success: t("closed", { name: pkg.name }),
      invalidate: UMRAH_KEYS,
    });

  const sortBy = (column: PackageColumn) => show({ ...sortedBy(column, params), page: 1 });

  const allSeasons = (
    <Button variant="link" onClick={() => setParams({ season: "", page: 1 })}>
      {t("season.all")}
    </Button>
  );

  return (
    <div>
      <div className="mb-3 flex flex-col items-start justify-between gap-4 md:mb-6 md:flex-row md:items-center">
        <div className="max-md:contents">
          <PageTitle page="umrah" />
          <p className="mt-1 text-sm text-muted-foreground max-md:hidden">{t("subtitle")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 max-md:w-full max-md:justify-between">
          <SeasonFilter season={params.season} current={currentSeason} onChange={chooseSeason} />
          <Button variant="outline" asChild className="max-md:hidden">
            <Link href={flightsHref(params.season)}>
              <PlaneTakeoff aria-hidden /> {flights("title")}
            </Link>
          </Button>
          {manage && (
            <Button onClick={() => setFormTarget({ kind: "create" })} className="max-md:hidden">
              <Plus aria-hidden /> {t("new")}
            </Button>
          )}
          <MoreMenu label={t("tools")} className="md:hidden">
            <DropdownMenuItem asChild>
              <Link href={flightsHref(params.season)}>
                <PlaneTakeoff aria-hidden /> {flights("title")}
              </Link>
            </DropdownMenuItem>
            {manage && (
              <DropdownMenuItem onSelect={() => setFormTarget({ kind: "create" })}>
                <Plus aria-hidden /> {t("new")}
              </DropdownMenuItem>
            )}
          </MoreMenu>
        </div>
      </div>

      <StatStrip
        failed={statsFailed}
        numbers={[
          { label: t("stats.outstandingShort"), value: stats && money(stats.outstanding) },
          { label: t("stats.openShort"), value: stats?.open },
          { label: t("stats.freeSeatsShort"), value: stats?.freeSeats },
          { label: t("stats.pilgrimsShort"), value: stats?.pilgrims },
        ]}
      />
      <StatGrid columns={4} className="max-md:hidden">
        <StatCard
          failed={statsFailed}
          icon={<PlaneTakeoff aria-hidden />}
          label={t("stats.open")}
          value={stats?.open}
          tone="bg-green-50 text-green-700"
        />
        <StatCard
          failed={statsFailed}
          icon={<Armchair aria-hidden />}
          label={t("stats.freeSeats")}
          value={stats?.freeSeats}
          tone="bg-amber-50 text-amber-600"
        />
        <StatCard
          failed={statsFailed}
          icon={<Users aria-hidden />}
          label={t("stats.pilgrims")}
          value={stats?.pilgrims}
          tone="bg-blue-50 text-blue-600"
        />
        <StatCard
          failed={statsFailed}
          icon={<Wallet aria-hidden />}
          label={t("stats.outstanding")}
          value={stats && money(stats.outstanding)}
          tone="bg-gray-100 text-gray-700"
        />
      </StatGrid>

      <section ref={section} className="overflow-clip rounded-2xl border border-gray-100 bg-card shadow-sm" aria-label={t("list")}>
        <ListFilters
          active={0}
          phoneOnly
          search={<SearchInput value={searchText} onChange={setSearchText} label={t("search")} placeholder={t("searchHint")} />}
          choices={<ChoiceButtons label={t("status")} options={statuses} value={params.status} onChange={(status) => show({ status, page: 1 })} />}
        >
          <PackageSortChoice sort={params} onSort={sortBy} />
        </ListFilters>

        <PackageTable
          packages={data?.items ?? []}
          loading={isPending || isFetching || isPastEnd(data)}
          failed={isError}
          sort={params}
          onSort={sortBy}
          empty={
            params.search || params.status ? (
              <>
                <p>{params.season === "" ? t("table.empty") : t("table.emptySeason", { season: String(params.season) })}</p>
                {params.season !== "" && allSeasons}
              </>
            ) : (
              <NothingYet text={params.season === "" ? t("table.nothingYet") : t("table.nothingYetSeason", { season: String(params.season) })}>
                {manage && (
                  <Button onClick={() => setFormTarget({ kind: "create" })}>
                    <Plus aria-hidden /> {t("new")}
                  </Button>
                )}
                {params.season !== "" && allSeasons}
              </NothingYet>
            )
          }
          onBook={setBooking}
          onEdit={manage ? (pkg) => setFormTarget({ kind: "edit", pkg }) : undefined}
          onClose={manage ? (pkg) => void closePackage(pkg) : undefined}
          onDelete={can("record.delete") ? setDeleting : undefined}
        />

        {data && <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPageChange={(page) => show({ page })} />}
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
