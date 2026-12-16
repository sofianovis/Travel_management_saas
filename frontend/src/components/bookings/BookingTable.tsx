"use client";

import { CardCell, CardRow, CardSort, CardTable, CardTableBody, CardTableHeader, CardTableStatus } from "@/components/data/CardTable";
import { Edit2, MessageCircle, Paperclip, Printer, Trash2, Wallet } from "lucide-react";
import { SortHead } from "@/components/data/SortHead";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TableHead } from "@/components/ui/table";
import type { BookingListParams } from "@/lib/api/queries";
import type { Booking, BookingSort, BookingStatus } from "@/lib/api/types";
import { openFile } from "@/lib/files";
import { formatMoney } from "@/lib/format";
import { BOOKING_STATUS_OPTIONS } from "@/lib/labels";
import { cn } from "cn";
import { BookingTypeIcon, PaymentBadge, STATUS_STYLE, isUrgent, remainingOf, reminderUrl } from "./booking-utils";

const COLUMNS = 9;
const SORTS: ReadonlyArray<{ value: BookingSort; label: string }> = [
  { value: "createdAt", label: "تاريخ التسجيل" },
  { value: "date", label: "تاريخ السفر" },
  { value: "customerName", label: "اسم العميل" },
  { value: "amount", label: "المبلغ" },
];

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

  // In the header row, or above the cards.
  const selectAll = (
    <Checkbox
      checked={all ? true : some ? "indeterminate" : false}
      onCheckedChange={() => onSelect(new Set(all ? [] : bookings.map((b) => b.id)))}
      aria-label="تحديد كل حجوزات الصفحة"
    />
  );

  return (
    <CardTable
      className="min-h-[400px]"
      toolbar={
        <>
          <label className="flex items-center gap-2 text-sm">{selectAll} تحديد الكل</label>
          <CardSort columns={SORTS} sort={sort} onSort={onSort} />
        </>
      }
    >
      <CardTableHeader>
        <TableHead className="ps-6">{selectAll}</TableHead>
        <TableHead>رقم الحجز</TableHead>
        <SortHead column="customerName" label="العميل" sort={sort} onSort={onSort} />
        <TableHead>الخدمة</TableHead>
        <SortHead column="date" label="تاريخ السفر" sort={sort} onSort={onSort} />
        <SortHead column="amount" label="المالية" sort={sort} onSort={onSort} />
        <TableHead>الحالة</TableHead>
        <TableHead>المسؤول</TableHead>
        <TableHead className="text-center">الإجراءات</TableHead>
      </CardTableHeader>
      <CardTableBody>
        {bookings.length === 0 ? (
          <CardTableStatus loading={loading} columns={COLUMNS} rows={6} empty="لا توجد حجوزات مطابقة." />
        ) : (
          bookings.map((b) => (
            <BookingRow key={b.id} booking={b} loading={loading} selected={selected.has(b.id)} onToggle={() => toggle(b.id)} {...actions} />
          ))
        )}
      </CardTableBody>
    </CardTable>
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
    <CardRow data-state={selected ? "selected" : undefined} className={cn(loading && "opacity-60", urgent && "bg-red-50 hover:bg-red-100")}>
      <CardCell layout="corner" className="ps-6">
        <Checkbox checked={selected} onCheckedChange={onToggle} aria-label={`تحديد الحجز ${b.reference}`} />
      </CardCell>
      <CardCell layout="title">
        <button type="button" onClick={() => onEdit(b)} dir="ltr" className="font-mono text-sm font-bold text-gray-800 hover:text-primary">
          {b.reference}
        </button>
        {b.pnr && (
          <p className="mt-0.5 text-xs text-gray-600">
            PNR:{" "}
            <span dir="ltr" className="font-mono font-bold">
              {b.pnr}
            </span>
          </p>
        )}
      </CardCell>
      <CardCell label="العميل">
        <p className="font-bold text-gray-900">{b.customerName}</p>
        {b.phone && (
          <p dir="ltr" className="mt-0.5 text-page-start font-mono text-xs text-gray-600">
            {b.phone}
          </p>
        )}
      </CardCell>
      <CardCell label="الخدمة">
        <div className="flex items-center gap-2">
          <BookingTypeIcon type={b.type} />
          <div>
            <p className="font-medium text-gray-700">{b.destination || "—"}</p>
            {b.provider && <p className="mt-0.5 text-xs text-gray-600">{b.provider}</p>}
          </div>
        </div>
      </CardCell>
      <CardCell label="تاريخ السفر" className="text-gray-600">
        <span dir="ltr">{b.date ?? "—"}</span>
        {urgent && <p className="text-xs font-bold text-red-700">سفر قريب</p>}
      </CardCell>
      <CardCell label="المالية">
        <p className="mb-1 font-bold text-gray-900">{formatMoney(b.amount)}</p>
        {cancelled ? (
          b.paidAmount > 0 && <p className="text-xs text-gray-600">رسوم إلغاء: {formatMoney(b.paidAmount)}</p>
        ) : (
          <>
            <PaymentBadge status={b.paymentStatus} />
            {b.paymentStatus === "partial" && <p className="mt-1 text-xs font-bold text-red-700">المتبقي: {formatMoney(remaining)}</p>}
          </>
        )}
        {b.pendingAmount > 0 && <p className="mt-1 text-xs font-medium text-orange-700">قيد التحصيل: {formatMoney(b.pendingAmount)}</p>}
      </CardCell>
      <CardCell label="الحالة">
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
      </CardCell>
      <CardCell label="المسؤول" className="text-xs text-gray-600">
        {b.createdBy?.name ?? "—"}
      </CardCell>
      <CardCell layout="actions">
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
      </CardCell>
    </CardRow>
  );
}
