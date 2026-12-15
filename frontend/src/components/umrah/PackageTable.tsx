"use client";

import Link from "next/link";
import { Building2, CalendarDays, Edit2, FolderOpen, PlaneTakeoff, Trash2, UserPlus } from "lucide-react";
import { SortHead } from "@/components/data/SortHead";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { PackageListParams } from "@/lib/api/queries";
import type { PackageSort, PackageStatus, UmrahPackage } from "@/lib/api/types";
import { ROOM_TYPES } from "@/lib/api/values";
import { packagePrice } from "@/lib/forms/umrah";
import { formatMoney } from "@/lib/format";
import { PACKAGE_STATUS_LABELS, ROOM_TYPE_LABELS } from "@/lib/labels";
import { cn } from "cn";
import { PACKAGE_STATUS_STYLE, freeSeats } from "./umrah-utils";

const COLUMNS = 6;

export interface PackageRowActions {
  onBook: (pkg: UmrahPackage) => void;
  onEdit: (pkg: UmrahPackage) => void;
  /** Left out for users who may not delete (the API allows agency admins only). */
  onDelete?: (pkg: UmrahPackage) => void;
}

export const packageHref = (id: string) => `/hajj-umrah/${id}`;

export function PackageStatusBadge({ status }: { status: PackageStatus }) {
  return (
    <Badge variant="outline" className={cn("font-bold", PACKAGE_STATUS_STYLE[status])}>
      {PACKAGE_STATUS_LABELS[status]}
    </Badge>
  );
}

/** Seats taken out of the capacity, as text and a bar. */
export function Occupancy({ pkg }: { pkg: Pick<UmrahPackage, "booked" | "capacity"> }) {
  const percent = Math.min(100, Math.round((pkg.booked / pkg.capacity) * 100));
  return (
    <div className="min-w-28">
      <p className="mb-1 flex justify-between text-xs">
        <span className="font-bold text-gray-700">
          {pkg.booked} من {pkg.capacity}
        </span>
        <span className="text-gray-500">{percent}%</span>
      </p>
      <div aria-hidden className="h-2 overflow-hidden rounded-full bg-gray-100">
        <div
          className={cn("h-full rounded-full", percent >= 100 ? "bg-red-500" : percent > 80 ? "bg-orange-500" : "bg-green-500")}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

/** One page of packages. The name opens the package's own page. */
export function PackageTable({
  packages,
  loading,
  sort,
  onSort,
  ...actions
}: {
  packages: UmrahPackage[];
  loading: boolean;
  sort: Pick<PackageListParams, "sort" | "direction">;
  onSort: (sort: PackageSort) => void;
} & PackageRowActions) {
  return (
    <div className="min-h-[300px] overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow className="text-xs text-muted-foreground">
            <SortHead column="name" label="البرنامج" sort={sort} onSort={onSort} className="ps-6" />
            <SortHead column="departure" label="تاريخ السفر" sort={sort} onSort={onSort} />
            <TableHead>الفنادق</TableHead>
            <TableHead>السعر للشخص</TableHead>
            <TableHead>المقاعد</TableHead>
            <TableHead className="text-center">الإجراءات</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading && packages.length === 0 ? (
            Array.from({ length: 4 }, (_, i) => (
              <TableRow key={i}>
                <TableCell colSpan={COLUMNS} className="px-6">
                  <Skeleton className="h-12 w-full" />
                </TableCell>
              </TableRow>
            ))
          ) : packages.length === 0 ? (
            <TableRow>
              <TableCell colSpan={COLUMNS} className="py-12 text-center text-muted-foreground">
                لا توجد برامج مطابقة.
              </TableCell>
            </TableRow>
          ) : (
            packages.map((pkg) => <PackageRow key={pkg.id} pkg={pkg} loading={loading} {...actions} />)
          )}
        </TableBody>
      </Table>
    </div>
  );
}

function PackageRow({ pkg, loading, onBook, onEdit, onDelete }: { pkg: UmrahPackage; loading: boolean } & PackageRowActions) {
  const prices = ROOM_TYPES.map((room) => [room, packagePrice(pkg, room)] as const).filter(([, price]) => price !== null);
  const blocked = pkg.status !== "open" ? "التسجيل غير مفتوح" : freeSeats(pkg) === 0 ? "البرنامج ممتلئ" : null;

  return (
    <TableRow className={cn(loading && "opacity-60")}>
      <TableCell className="ps-6">
        <PackageStatusBadge status={pkg.status} />
        <p className="mt-1">
          <Link href={packageHref(pkg.id)} className="font-bold text-gray-900 hover:text-primary">
            {pkg.name}
          </Link>
        </p>
        {pkg.flight && (
          <p className="mt-0.5 flex items-center gap-1 text-xs text-gray-500">
            <PlaneTakeoff aria-hidden className="size-3" /> {pkg.flight}
          </p>
        )}
      </TableCell>
      <TableCell>
        <p className="flex items-center gap-1 font-bold text-gray-800">
          <CalendarDays aria-hidden className="size-4 text-primary" /> <span dir="ltr">{pkg.departure ?? "—"}</span>
        </p>
        {pkg.returnDate && (
          <p className="mt-0.5 text-xs text-gray-500">
            العودة: <span dir="ltr">{pkg.returnDate}</span>
          </p>
        )}
      </TableCell>
      <TableCell className="text-xs text-gray-600">
        <Hotel city="مكة" name={pkg.makkahHotel} />
        <Hotel city="المدينة" name={pkg.madinahHotel} />
      </TableCell>
      <TableCell>
        {prices.length === 0 ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          prices.map(([room, price]) => (
            <p key={room} className="text-xs text-gray-500">
              {ROOM_TYPE_LABELS[room]}: <span className="font-bold text-gray-900">{formatMoney(price ?? 0)}</span>
            </p>
          ))
        )}
      </TableCell>
      <TableCell>
        <Occupancy pkg={pkg} />
      </TableCell>
      <TableCell>
        <div className="flex items-center justify-center gap-1">
          <Button size="sm" onClick={() => onBook(pkg)} disabled={blocked !== null} title={blocked ?? undefined}>
            <UserPlus aria-hidden /> حجز
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href={packageHref(pkg.id)} aria-label={`فتح برنامج ${pkg.name}`}>
              <FolderOpen aria-hidden /> فتح
            </Link>
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={() => onEdit(pkg)} aria-label={`تعديل ${pkg.name}`} title="تعديل">
            <Edit2 aria-hidden />
          </Button>
          {onDelete && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => onDelete(pkg)}
              aria-label={`حذف ${pkg.name}`}
              title="حذف"
              className="hover:bg-red-50 hover:text-red-600"
            >
              <Trash2 aria-hidden />
            </Button>
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}

function Hotel({ city, name }: { city: string; name: string | null }) {
  if (!name) return null;
  return (
    <p className="flex items-center gap-1">
      <Building2 aria-hidden className="size-3 text-amber-500" /> {city}: <span className="font-medium text-gray-800">{name}</span>
    </p>
  );
}
