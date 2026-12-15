"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Armchair, Moon, PlaneTakeoff, Plus, Search, Users, Wallet } from "lucide-react";
import { Pagination } from "@/components/data/Pagination";
import { StatCard } from "@/components/data/StatCard";
import { useSessionUser } from "@/components/shell/SessionContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { isAgencyAdmin, useUmrahPage, useUmrahStats, type PackageListParams } from "@/lib/api/queries";
import type { PackageSort, PackageStatus, UmrahPackage } from "@/lib/api/types";
import { PACKAGE_SORTS, PACKAGE_STATUSES } from "@/lib/api/values";
import { formatMoney } from "@/lib/format";
import { PACKAGE_STATUS_OPTIONS } from "@/lib/labels";
import { oneOf, pageFrom, useLastPageFallback, useSearchText } from "@/lib/list-params";
import { PackageDeleteDialog } from "./PackageDeleteDialog";
import { PackageFormDialog, type PackageFormTarget } from "./PackageFormDialog";
import { PackageTable } from "./PackageTable";
import { UmrahBookingDialog } from "./UmrahBookingDialog";

/** Radix values cannot be "", so "no filter" travels as this. */
const ALL = "all";

/** Reads the table filters from the URL, so a reload or a shared link shows the same view. */
function useListParams(): [PackageListParams, (next: Partial<PackageListParams>) => void] {
  const url = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const params: PackageListParams = {
    page: pageFrom(url.get("page")),
    search: url.get("q") ?? "",
    status: oneOf(url.get("status"), PACKAGE_STATUSES, ""),
    sort: oneOf(url.get("sort"), PACKAGE_SORTS, "departure"),
    direction: oneOf(url.get("dir"), ["asc", "desc"], "desc"),
  };

  const update = (next: Partial<PackageListParams>) => {
    const p = { ...params, ...next };
    const qs = new URLSearchParams();
    // Defaults are left out, to keep the address short.
    if (p.search) qs.set("q", p.search);
    if (p.status) qs.set("status", p.status);
    if (p.sort !== "departure") qs.set("sort", p.sort);
    if (p.direction !== "desc") qs.set("dir", p.direction);
    if (p.page > 1) qs.set("page", String(p.page));
    const query = qs.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  return [params, update];
}

/** The Umrah page: numbers, filters and the paged list of packages. Each package has its own page. */
export function UmrahView() {
  const admin = isAgencyAdmin(useSessionUser());
  const [params, setParams] = useListParams();
  const { data, isFetching, isPending } = useUmrahPage(params);
  const { data: stats } = useUmrahStats();
  const [searchText, setSearchText] = useSearchText(params.search, (search) => setParams({ search, page: 1 }));
  useLastPageFallback(data, params.page, (page) => setParams({ page }));

  const [formTarget, setFormTarget] = useState<PackageFormTarget | null>(null);
  const [booking, setBooking] = useState<UmrahPackage | null>(null);
  const [deleting, setDeleting] = useState<UmrahPackage | null>(null);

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
            <Moon className="text-primary" aria-hidden /> رحلات الحج والعمرة
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">البرامج والحجوزات والتأشيرات وتسكين المعتمرين.</p>
        </div>
        <Button onClick={() => setFormTarget({ kind: "create" })}>
          <Plus aria-hidden /> برنامج جديد
        </Button>
      </div>

      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 md:gap-6">
        <StatCard icon={<PlaneTakeoff aria-hidden />} label="برامج مفتوحة للتسجيل" value={stats?.open} tone="bg-green-50 text-green-600" />
        <StatCard icon={<Armchair aria-hidden />} label="مقاعد شاغرة فيها" value={stats?.freeSeats} tone="bg-amber-50 text-amber-600" />
        <StatCard icon={<Users aria-hidden />} label="المعتمرون المسجلون" value={stats?.pilgrims} tone="bg-blue-50 text-blue-600" />
        <StatCard
          icon={<Wallet aria-hidden />}
          label="مستحقات لم تُدفع بعد"
          value={stats && formatMoney(stats.outstanding)}
          tone="bg-red-50 text-red-600"
          warn
        />
      </div>

      <section className="overflow-hidden rounded-2xl border border-gray-100 bg-card shadow-sm" aria-label="قائمة البرامج">
        <div className="flex flex-col items-center justify-between gap-4 border-b border-gray-100 bg-muted/50 p-5 md:flex-row">
          <Tabs value={params.status || ALL} onValueChange={(value) => setParams({ status: value === ALL ? "" : (value as PackageStatus), page: 1 })}>
            <TabsList>
              <TabsTrigger value={ALL}>الكل</TabsTrigger>
              {PACKAGE_STATUS_OPTIONS.map((option) => (
                <TabsTrigger key={option.value} value={option.value}>
                  {option.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <div className="relative w-full md:w-96">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="البرنامج، الفندق، اسم معتمر، جواز، رقم حجز..."
              aria-label="البحث في برامج العمرة"
              className="pr-9"
            />
          </div>
        </div>

        <PackageTable
          packages={data?.items ?? []}
          loading={isPending || isFetching}
          sort={params}
          onSort={sortBy}
          onBook={setBooking}
          onEdit={(pkg) => setFormTarget({ kind: "edit", pkg })}
          onDelete={admin ? setDeleting : undefined}
        />

        {data && <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPageChange={(page) => setParams({ page })} />}
      </section>

      <PackageFormDialog target={formTarget} onClose={() => setFormTarget(null)} />
      <UmrahBookingDialog packageId={booking?.id ?? null} onClose={() => setBooking(null)} />
      <PackageDeleteDialog pkg={deleting} onClose={() => setDeleting(null)} />
    </div>
  );
}
