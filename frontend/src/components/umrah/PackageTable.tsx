"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { CardCell, CardSort, CardTable, CardTableBody, CardTableHeader, CardTableStatus, ShortCardRow } from "@/components/data/CardTable";
import { Day } from "@/components/data/Day";
import { RowAction, RowMenu } from "@/components/data/RowAction";
import { Building2, CalendarDays, Edit2, FolderOpen, Lock, PlaneTakeoff, Trash2, UserPlus } from "lucide-react";
import { useTranslations } from "use-intl";
import { SortHead } from "@/components/data/SortHead";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { TableHead } from "@/components/ui/table";
import type { PackageListParams } from "@/lib/api/queries";
import type { PackageSort, PackageStatus, UmrahPackage, UmrahStay } from "@/lib/api/types";
import { ROOM_TYPES } from "@/lib/api/values";
import { dayFirst, isolated } from "@/lib/format";
import { useFlightText } from "@/lib/i18n/use-flight-text";
import { useMoney } from "@/lib/i18n/use-money";
import { useStayCity } from "@/lib/i18n/use-stay-city";
import { packagePrice } from "@/lib/umrah/travellers";
import { cn } from "cn";
import { PACKAGE_STATUS_STYLE, packageHref } from "./umrah-utils";

const COLUMNS = 6;

export interface PackageRowActions {
  onBook: (pkg: UmrahPackage) => void;
  /** Editing and closing are left out without the 'umrah.manage' right. */
  onEdit?: (pkg: UmrahPackage) => void;
  /** Takes no more bookings. */
  onClose?: (pkg: UmrahPackage) => void;
  /** Left out without the 'record.delete' right. */
  onDelete?: (pkg: UmrahPackage) => void;
}

export function PackageStatusBadge({ status }: { status: PackageStatus }) {
  const t = useTranslations("labels");
  return (
    <Badge variant="outline" className={cn("font-bold", PACKAGE_STATUS_STYLE[status])}>
      {t(`packageStatus.${status}`)}
    </Badge>
  );
}

/** Seats taken out of those there are, as text and a bar. */
export function SeatsBar({ taken, seats }: { taken: number; seats: number }) {
  const t = useTranslations();
  const percent = Math.min(100, Math.round((taken / seats) * 100));
  return (
    <div className="min-w-28">
      <p className="mb-1 flex justify-between text-xs">
        <span className="font-bold text-gray-700">{t("umrah.occupancy", { booked: taken, capacity: seats })}</span>
        <span className="text-gray-500">{t("common.percent", { value: String(percent) })}</span>
      </p>
      <div aria-hidden className="h-2 overflow-hidden rounded-full bg-gray-100">
        <div
          className={cn("h-full rounded-full", percent >= 100 ? "bg-gray-800" : percent > 80 ? "bg-orange-500" : "bg-green-500")}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

/** The seats of a programme. Under them: the infants, who take none, and the plane when it has fewer left than the programme. */
export function Occupancy({ pkg }: { pkg: Pick<UmrahPackage, "booked" | "capacity" | "infants" | "freeSeats"> }) {
  const t = useTranslations();
  return (
    <div>
      <SeatsBar taken={pkg.booked} seats={pkg.capacity} />
      {pkg.infants > 0 && <p className="mt-1 text-xs text-gray-500">{t("umrah.infants", { count: pkg.infants })}</p>}
      {pkg.freeSeats < pkg.capacity - pkg.booked && (
        <p className="mt-1 text-xs font-bold text-amber-800">{t("umrahFlights.left", { count: pkg.freeSeats })}</p>
      )}
    </div>
  );
}

type Order = Pick<PackageListParams, "sort" | "direction">;
/** The columns that sort the list. */
export type PackageColumn = Exclude<PackageSort, "next">;

/**
 * The order after a press on a column. The dates have two: the next departure
 * first (those that left come after), and the latest one first.
 */
export function sortedBy(column: PackageColumn, { sort, direction }: Order): Order {
  if (column === "name") return { sort: "name", direction: sort === "name" && direction === "asc" ? "desc" : "asc" };
  const soonest = sort === "next" || (sort === "departure" && direction === "asc");
  return soonest ? { sort: "departure", direction: "desc" } : { sort: "next", direction: "asc" };
}

/** The column the order belongs to: "the next departure first" is the dates, going up. */
const columnOrder = ({ sort, direction }: Order) => ({ sort: sort === "next" ? ("departure" as const) : sort, direction });

/** The order of the cards, in place of the column headers. */
export function PackageSortChoice({ sort, onSort, className }: { sort: Order; onSort: (column: PackageColumn) => void; className?: string }) {
  const t = useTranslations("umrah.table");
  const sorts: ReadonlyArray<{ value: PackageColumn; label: string }> = [
    { value: "departure", label: t("travelDate") },
    { value: "name", label: t("name") },
  ];
  return <CardSort columns={sorts} sort={columnOrder(sort)} onSort={onSort} className={className} />;
}

/** One page of packages. The name opens the package's own page. */
export function PackageTable({
  packages,
  loading,
  failed,
  sort,
  onSort,
  empty,
  ...actions
}: {
  packages: UmrahPackage[];
  loading: boolean;
  failed: boolean;
  sort: Order;
  onSort: (column: PackageColumn) => void;
  /** Shown when nothing matches. */
  empty: ReactNode;
} & PackageRowActions) {
  const t = useTranslations("umrah.table");
  const order = columnOrder(sort);
  return (
    <CardTable wide className="min-h-[300px]" toolbar={<PackageSortChoice sort={sort} onSort={onSort} />} toolbarClassName="max-md:hidden">
      <CardTableHeader>
        <SortHead column="name" label={t("package")} sort={order} onSort={onSort} className="ps-6" />
        <SortHead column="departure" label={t("travelDate")} sort={order} onSort={onSort} />
        <TableHead>{t("hotels")}</TableHead>
        <TableHead>{t("price")}</TableHead>
        <TableHead>{t("seats")}</TableHead>
        <TableHead className="text-center">{t("actions")}</TableHead>
      </CardTableHeader>
      <CardTableBody short>
        {packages.length === 0 ? (
          <CardTableStatus loading={loading} failed={failed} columns={COLUMNS} rows={4} empty={empty} />
        ) : (
          packages.map((pkg) => <PackageRow key={pkg.id} pkg={pkg} loading={loading} {...actions} />)
        )}
      </CardTableBody>
    </CardTable>
  );
}

function PackageRow({ pkg, loading, onBook, onEdit, onClose, onDelete }: { pkg: UmrahPackage; loading: boolean } & PackageRowActions) {
  const t = useTranslations("umrah.table");
  const umrah = useTranslations("umrah");
  const common = useTranslations("common");
  const labels = useTranslations("labels");
  const list = useTranslations("common.list");
  const money = useMoney();
  // Adults only: the children's prices are on the programme's own page.
  const prices = ROOM_TYPES.map((roomType) => [roomType, packagePrice(pkg, { kind: "adult", roomType })] as const).filter(
    ([, price]) => price !== null,
  );
  const flight = useFlightText();
  // The first plane only: the others are on the programme's own page.
  const plane = pkg.flight ? flight.plane(pkg.flight.outbound[0]) : pkg.airline && isolated(pkg.airline);
  const full = pkg.freeSeats === 0 && umrah(pkg.booked < pkg.capacity ? "blocked.planeFull" : "blocked.full");
  const blocked = pkg.status !== "open" ? umrah("blocked.closed") : full || null;

  return (
    <ShortCardRow
      className={cn(loading && "opacity-60")}
      short={{
        icon: <PlaneTakeoff aria-hidden className="size-4" />,
        title: pkg.name,
        // Seats matter while they can be sold.
        amount:
          pkg.status !== "open" ? (
            labels(`packageStatus.${pkg.status}`)
          ) : full ? (
            <b className="font-bold text-orange-700">{pkg.booked < pkg.capacity ? full : t("full")}</b>
          ) : (
            <b className="font-bold">{t("free", { count: pkg.freeSeats })}</b>
          ),
        line: (
          <>
            <Day date={pkg.departure} />
            {plane && <> · {plane}</>}
          </>
        ),
        note: umrah("occupancy", { booked: pkg.booked, capacity: pkg.capacity }),
        page: { href: packageHref(pkg.id), label: list("details", { name: isolated(pkg.name) }) },
      }}
    >
      <CardCell layout="title" className="ps-6">
        <p>
          <Link href={packageHref(pkg.id)} className="font-bold text-gray-900 hover:underline">
            {pkg.name}
          </Link>
        </p>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2">
          <PackageStatusBadge status={pkg.status} />
          {plane && (
            <p className="flex items-center gap-1 text-xs text-gray-500">
              <PlaneTakeoff aria-hidden className="size-3" /> {plane}
            </p>
          )}
        </div>
      </CardCell>
      <CardCell label={t("travelDate")}>
        <p className="flex items-center gap-1 font-bold text-gray-800">
          <CalendarDays aria-hidden className="size-4 text-gray-500" /> <Day date={pkg.departure} />
        </p>
        {pkg.returnDate && (
          <p className="mt-0.5 text-xs text-gray-500">
            {t.rich("return", {
              date: dayFirst(pkg.returnDate),
              d: (chunks) => (
                <bdi dir="ltr" className="whitespace-nowrap">
                  {chunks}
                </bdi>
              ),
            })}
          </p>
        )}
      </CardCell>
      <CardCell label={t("hotels")} className="text-sm text-gray-600">
        {pkg.stays.length === 0 && "—"}
        {pkg.stays.map((stay) => (
          <Stay key={stay.id} stay={stay} />
        ))}
      </CardCell>
      <CardCell label={t("price")}>
        {prices.length === 0 ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <div className="as-table:flex as-table:max-w-64 as-table:flex-wrap as-table:gap-x-3">
            {prices.map(([room, price]) => (
              <p key={room} className="text-xs text-gray-500">
                {t.rich("labelled", {
                  label: labels(`roomType.${room}`),
                  value: money(price ?? 0),
                  v: (chunks) => <span className="font-bold text-gray-900">{chunks}</span>,
                })}
              </p>
            ))}
          </div>
        )}
      </CardCell>
      <CardCell label={t("seats")}>
        <Occupancy pkg={pkg} />
      </CardCell>
      <CardCell layout="actions">
        <div className="flex items-center justify-center gap-1 as-cards:flex-wrap">
          <Button variant="outline" size="sm" onClick={() => onBook(pkg)} disabled={blocked !== null} title={blocked ?? undefined}>
            <UserPlus aria-hidden /> {t("book")}
          </Button>
          {/* On cards, the row itself goes there. */}
          <Button variant="ghost" size="icon-sm" asChild title={t("open")} className="as-cards:hidden">
            <Link href={packageHref(pkg.id)} aria-label={t("openLabel", { name: pkg.name })}>
              <FolderOpen aria-hidden />
            </Link>
          </Button>
          {onEdit && (
            <RowAction
              icon={<Edit2 aria-hidden />}
              word={common("edit")}
              label={t("edit", { name: pkg.name })}
              title={common("edit")}
              onClick={() => onEdit(pkg)}
            />
          )}
          {/* A package with pilgrims, or money recorded on it, stays in the history: it is closed, not deleted. */}
          {onDelete && pkg.booked + pkg.infants === 0 && !pkg.everPaid ? (
            <RowMenu label={t("more", { name: isolated(pkg.name) })}>
              <DropdownMenuItem variant="destructive" onSelect={() => onDelete(pkg)}>
                <Trash2 aria-hidden /> {t("delete", { name: isolated(pkg.name) })}
              </DropdownMenuItem>
            </RowMenu>
          ) : (
            onClose &&
            pkg.status === "open" && (
              <RowMenu label={t("more", { name: isolated(pkg.name) })}>
                <DropdownMenuItem onSelect={() => onClose(pkg)}>
                  <Lock aria-hidden /> {t("closeTitle")}
                </DropdownMenuItem>
              </RowMenu>
            )
          )}
        </div>
      </CardCell>
    </ShortCardRow>
  );
}

/** A hotel stay in one line: city, hotel, nights. */
function Stay({ stay }: { stay: UmrahStay }) {
  const t = useTranslations("umrah");
  const cityOf = useStayCity();
  const value = [stay.hotel && isolated(stay.hotel), stay.nights && t("nights", { count: stay.nights })].filter(Boolean).join(" · ") || "—";
  return (
    <p className="flex items-center gap-1">
      <Building2 aria-hidden className="size-3 text-amber-500" />
      <span>
        {t.rich("table.labelled", { label: cityOf(stay), value, v: (chunks) => <span className="font-medium text-gray-800">{chunks}</span> })}
      </span>
    </p>
  );
}
