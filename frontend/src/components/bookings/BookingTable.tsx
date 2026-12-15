"use client";

import { ArrowDown, ArrowUp, ArrowUpDown, Edit2, MessageCircle, Paperclip, Printer, Trash2, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { BookingListParams } from "@/lib/api/queries";
import type { Booking, BookingSort, BookingStatus } from "@/lib/api/types";
import { openFile } from "@/lib/files";
import { formatMoney } from "@/lib/format";
import { BOOKING_STATUS_OPTIONS } from "@/lib/labels";
import { cn } from "cn";
import { BookingTypeIcon, PaymentBadge, STATUS_STYLE, isUrgent, remainingOf, reminderUrl } from "./booking-utils";

const COLUMNS = 9;

/** What can be done with a row; the page opens the matching dialog. */
export interface BookingRowActions {
  onEdit: (booking: Booking) => void;
  onPay: (booking: Booking) => void;
  onPrint: (booking: Booking) => void;
  onStatus: (booking: Booking, status: BookingStatus) => void;
  /** Left out for users who may not delete (the API allows agency admins only). */
  onDelete?: (booking: Booking) => void;
}

/** One page of bookings. Rows leaving within two days and not settled are tinted red. */
export function BookingTable({
  bookings,
  loading,
  sort,
  onSort,
  selected,
  onSelect,
  ...actions
}: {
  bookings: Booking[];
  loading: boolean;
  sort: Pick<BookingListParams, "sort" | "direction">;
  onSort: (sort: BookingSort) => void;
  /** Ids ticked for the bulk actions. */
  selected: ReadonlySet<string>;
  onSelect: (ids: ReadonlySet<string>) => void;
} & BookingRowActions) {
  const all = bookings.length > 0 && bookings.every((b) => selected.has(b.id));
  const some = bookings.some((b) => selected.has(b.id));

  const toggle = (id: string) => {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    onSelect(next);
  };

  return (
    <div className="min-h-[400px] overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow className="text-xs text-muted-foreground">
            <TableHead className="ps-6">
              <Checkbox
                checked={all ? true : some ? "indeterminate" : false}
                onCheckedChange={() => onSelect(new Set(all ? [] : bookings.map((b) => b.id)))}
                aria-label="تحديد كل حجوزات الصفحة"
              />
            </TableHead>
            <TableHead>رقم الحجز</TableHead>
            <SortHead column="customerName" label="العميل" sort={sort} onSort={onSort} />
            <TableHead>الخدمة</TableHead>
            <SortHead column="date" label="تاريخ السفر" sort={sort} onSort={onSort} />
            <SortHead column="amount" label="المالية" sort={sort} onSort={onSort} />
            <TableHead>الحالة</TableHead>
            <TableHead>المسؤول</TableHead>
            <TableHead className="text-center">الإجراءات</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading && bookings.length === 0 ? (
            Array.from({ length: 6 }, (_, i) => (
              <TableRow key={i}>
                <TableCell colSpan={COLUMNS} className="px-6">
                  <Skeleton className="h-9 w-full" />
                </TableCell>
              </TableRow>
            ))
          ) : bookings.length === 0 ? (
            <TableRow>
              <TableCell colSpan={COLUMNS} className="py-12 text-center text-muted-foreground">
                لا توجد حجوزات مطابقة.
              </TableCell>
            </TableRow>
          ) : (
            bookings.map((b) => (
              <BookingRow key={b.id} booking={b} loading={loading} selected={selected.has(b.id)} onToggle={() => toggle(b.id)} {...actions} />
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}

function BookingRow({
  booking: b,
  loading,
  selected,
  onToggle,
  onEdit,
  onPay,
  onPrint,
  onStatus,
  onDelete,
}: { booking: Booking; loading: boolean; selected: boolean; onToggle: () => void } & BookingRowActions) {
  const urgent = isUrgent(b);
  const remaining = remainingOf(b);
  const cancelled = b.status === "cancelled";
  const whatsapp = reminderUrl(b);
  const attachment = b.attachmentFile;

  return (
    <TableRow data-state={selected ? "selected" : undefined} className={cn(loading && "opacity-60", urgent && "bg-red-50 hover:bg-red-100")}>
      <TableCell className="ps-6">
        <Checkbox checked={selected} onCheckedChange={onToggle} aria-label={`تحديد الحجز ${b.reference}`} />
      </TableCell>
      <TableCell>
        <button type="button" onClick={() => onEdit(b)} dir="ltr" className="font-mono text-sm font-bold text-gray-800 hover:text-primary">
          {b.reference}
        </button>
        {b.pnr && (
          <p className="mt-0.5 text-xs text-gray-500">
            PNR:{" "}
            <span dir="ltr" className="font-mono font-bold">
              {b.pnr}
            </span>
          </p>
        )}
      </TableCell>
      <TableCell>
        <p className="font-bold text-gray-900">{b.customerName}</p>
        {b.phone && (
          <p dir="ltr" className="mt-0.5 text-end font-mono text-xs text-gray-400">
            {b.phone}
          </p>
        )}
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-2">
          <BookingTypeIcon type={b.type} />
          <div>
            <p className="font-medium text-gray-700">{b.destination || "—"}</p>
            {b.provider && <p className="mt-0.5 text-xs text-gray-400">{b.provider}</p>}
          </div>
        </div>
      </TableCell>
      <TableCell className="text-gray-600">
        <span dir="ltr">{b.date ?? "—"}</span>
        {urgent && <p className="text-[10px] font-bold text-red-600">سفر قريب</p>}
      </TableCell>
      <TableCell>
        <p className="mb-1 font-bold text-gray-900">{formatMoney(b.amount)}</p>
        {cancelled ? (
          b.paidAmount > 0 && <p className="text-xs text-gray-500">رسوم إلغاء: {formatMoney(b.paidAmount)}</p>
        ) : (
          <>
            <PaymentBadge status={b.paymentStatus} />
            {b.paymentStatus === "partial" && <p className="mt-1 text-xs font-bold text-red-600">المتبقي: {formatMoney(remaining)}</p>}
          </>
        )}
      </TableCell>
      <TableCell>
        <Select value={b.status} onValueChange={(value) => onStatus(b, value as BookingStatus)}>
          <SelectTrigger size="sm" aria-label={`حالة الحجز ${b.reference}`} className={cn("rounded-full text-xs font-bold", STATUS_STYLE[b.status])}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {BOOKING_STATUS_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </TableCell>
      <TableCell className="text-xs text-gray-600">{b.createdBy?.name ?? "—"}</TableCell>
      <TableCell>
        <div className="flex items-center justify-center gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => onPay(b)}
            // Nothing to receive and nothing to give back.
            disabled={remaining <= 0 && b.paidAmount <= 0}
            aria-label={`مدفوعات الحجز ${b.reference}`}
            title="تسجيل دفعة أو استرجاع"
            className="hover:bg-green-50 hover:text-green-700"
          >
            <Wallet aria-hidden />
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={() => onEdit(b)} aria-label={`تعديل الحجز ${b.reference}`} title="تعديل">
            <Edit2 aria-hidden />
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={() => onPrint(b)} aria-label={`طباعة إيصال الحجز ${b.reference}`} title="طباعة الإيصال">
            <Printer aria-hidden />
          </Button>
          {whatsapp && (
            <Button variant="ghost" size="icon-sm" asChild className="hover:bg-green-50 hover:text-green-700">
              <a href={whatsapp} target="_blank" rel="noopener noreferrer" aria-label={`تذكير ${b.customerName} على واتساب`} title="تذكير على واتساب">
                <MessageCircle aria-hidden />
              </a>
            </Button>
          )}
          {attachment && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => void openFile(attachment)}
              aria-label={`فتح المرفق: ${attachment.originalName}`}
              title="فتح المرفق"
            >
              <Paperclip aria-hidden />
            </Button>
          )}
          {onDelete && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => onDelete(b)}
              aria-label={`حذف الحجز ${b.reference}`}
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

/** A column header that sorts the whole list (on the server), not just this page. */
function SortHead({
  column,
  label,
  sort,
  onSort,
}: {
  column: BookingSort;
  label: string;
  sort: Pick<BookingListParams, "sort" | "direction">;
  onSort: (sort: BookingSort) => void;
}) {
  const active = sort.sort === column;
  const Icon = !active ? ArrowUpDown : sort.direction === "asc" ? ArrowUp : ArrowDown;
  return (
    <TableHead aria-sort={active ? (sort.direction === "asc" ? "ascending" : "descending") : "none"}>
      <button
        type="button"
        onClick={() => onSort(column)}
        className={cn("flex items-center gap-1 hover:text-primary", active && "font-bold text-primary")}
      >
        {label} <Icon aria-hidden className="size-3" />
      </button>
    </TableHead>
  );
}
