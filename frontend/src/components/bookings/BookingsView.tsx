"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { CalendarCheck, Download, Loader2, Plus } from "lucide-react";
import { Pagination } from "@/components/data/Pagination";
import { useSessionUser } from "@/components/shell/SessionContext";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api/client";
import { isAgencyAdmin, useApiAction, useBookingPage, useInvalidate, type BookingListParams } from "@/lib/api/queries";
import type { Booking, BookingSort, BookingStatus } from "@/lib/api/types";
import { BOOKING_DATE_FIELDS, BOOKING_PAYMENT_STATUSES, BOOKING_PERIODS, BOOKING_SORTS, BOOKING_STATUSES, BOOKING_TYPES } from "@/lib/api/values";
import { formatMoney } from "@/lib/format";
import { BOOKING_KEYS, exportBookingsCsv } from "./booking-utils";
import { BookingCancelDialog } from "./BookingCancelDialog";
import { BookingFilters } from "./BookingFilters";
import { BookingFormDialog, type BookingFormTarget } from "./BookingFormDialog";
import { BookingPaymentDialog } from "./BookingPaymentDialog";
import { BookingReceipt } from "./BookingReceipt";
import { BookingStats } from "./BookingStats";
import { BookingTable } from "./BookingTable";

/** `value` when it is one of the allowed ones, else the fallback (the URL can hold anything). */
function oneOf<T extends string, F extends string>(value: string | null, allowed: readonly T[], fallback: F): T | F {
  return (allowed as readonly string[]).includes(value ?? "") ? (value as T) : fallback;
}

/** Reads the table filters from the URL, so a reload or a shared link shows the same view. */
function useListParams(): [BookingListParams, (next: Partial<BookingListParams>) => void] {
  const url = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const params: BookingListParams = {
    page: Math.max(1, Number.parseInt(url.get("page") ?? "1", 10) || 1),
    search: url.get("q") ?? "",
    type: oneOf(url.get("type"), BOOKING_TYPES, ""),
    status: oneOf(url.get("status"), BOOKING_STATUSES, ""),
    paymentStatus: oneOf(url.get("payment"), BOOKING_PAYMENT_STATUSES, ""),
    period: oneOf(url.get("period"), BOOKING_PERIODS, ""),
    dateField: oneOf(url.get("by"), BOOKING_DATE_FIELDS, "travel"),
    sort: oneOf(url.get("sort"), BOOKING_SORTS, "createdAt"),
    direction: oneOf(url.get("dir"), ["asc", "desc"], "desc"),
  };

  const update = (next: Partial<BookingListParams>) => {
    const p = { ...params, ...next };
    const qs = new URLSearchParams();
    // Defaults are left out, to keep the address short.
    if (p.search) qs.set("q", p.search);
    if (p.type) qs.set("type", p.type);
    if (p.status) qs.set("status", p.status);
    if (p.paymentStatus) qs.set("payment", p.paymentStatus);
    if (p.period) qs.set("period", p.period);
    if (p.period && p.dateField !== "travel") qs.set("by", p.dateField);
    if (p.sort !== "createdAt") qs.set("sort", p.sort);
    if (p.direction !== "desc") qs.set("dir", p.direction);
    if (p.page > 1) qs.set("page", String(p.page));
    const query = qs.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  return [params, update];
}

const NO_FILTERS: Partial<BookingListParams> = { search: "", type: "", status: "", paymentStatus: "", period: "", dateField: "travel", page: 1 };

/** A deletion waiting for confirmation: one row, or the ticked ones. */
type Deletion = Booking[];

/** The bookings page: numbers, filters, the paged table and the booking dialogs. */
export function BookingsView() {
  const admin = isAgencyAdmin(useSessionUser());
  const run = useApiAction();
  const invalidate = useInvalidate();
  const [params, setParams] = useListParams();
  const { data, isFetching, isPending } = useBookingPage(params);
  const bookings = data?.items ?? [];

  // The search box updates the URL 300 ms after typing stops. When the URL
  // changes by itself (a result picked in the navbar search), the box follows.
  const [searchText, setSearchText] = useState(params.search);
  const [syncedSearch, setSyncedSearch] = useState(params.search);
  if (params.search !== syncedSearch) {
    setSyncedSearch(params.search);
    if (params.search !== searchText.trim()) setSearchText(params.search);
  }
  const applySearch = useEffectEvent((value: string) => {
    if (value !== params.search) setParams({ search: value, page: 1 });
  });
  useEffect(() => {
    const timer = setTimeout(() => applySearch(searchText.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  // A page past the end (e.g. after deleting its last row) falls back to the last page.
  const lastPage = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : undefined;
  const goToLastPage = useEffectEvent((last: number) => {
    if (params.page > last) setParams({ page: last });
  });
  useEffect(() => {
    if (lastPage !== undefined) goToLastPage(lastPage);
  }, [lastPage]);

  const [formTarget, setFormTarget] = useState<BookingFormTarget | null>(null);
  const [paying, setPaying] = useState<Booking | null>(null);
  const [cancelling, setCancelling] = useState<Booking | null>(null);
  const [deleting, setDeleting] = useState<Deletion | null>(null);
  const [printing, setPrinting] = useState<Booking | null>(null);
  const [exporting, setExporting] = useState(false);
  const [busy, setBusy] = useState(false);

  // Ticked rows count only while they are on screen.
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const selection = bookings.filter((b) => ticked.has(b.id));

  // F2 opens a new booking, unless a dialog is already open.
  const dialogOpen = !!(formTarget || paying || cancelling || deleting);
  const onShortcut = useEffectEvent((e: KeyboardEvent) => {
    if (e.key !== "F2" || dialogOpen) return;
    e.preventDefault();
    setFormTarget({ kind: "create" });
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onShortcut(e);
    document.addEventListener("keydown", listener);
    return () => document.removeEventListener("keydown", listener);
  }, []);

  const sortBy = (sort: BookingSort) => {
    const first = sort === "customerName" ? "asc" : "desc"; // names A→Z, biggest amounts and latest dates first
    const same = params.sort === sort;
    setParams({ sort, direction: same ? (params.direction === "asc" ? "desc" : "asc") : first, page: 1 });
  };

  const changeStatus = async (booking: Booking, status: BookingStatus) => {
    if (status === booking.status) return;
    // Cancelling asks what happens to the money first.
    if (status === "cancelled") return setCancelling(booking);
    await run(() => api.patch(`/bookings/${booking.id}`, { status }), { success: "تم تحديث حالة الحجز", invalidate: BOOKING_KEYS });
  };

  /** One request per booking; reports how many failed, with the first reason. */
  const forEach = async (targets: Booking[], request: (booking: Booking) => Promise<unknown>, success: string) => {
    setBusy(true);
    const results = await Promise.allSettled(targets.map(request));
    setBusy(false);
    const failed = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    if (failed.length === 0) toast.success(success);
    else toast.error(`تعذر تنفيذ ${failed.length} من ${results.length}: ${errorMessage(failed[0].reason)}`);
    setTicked(new Set());
    void invalidate(...BOOKING_KEYS);
  };

  const confirmSelected = async () => {
    // Cancelled bookings are left alone: confirming would silently reopen them.
    const targets = selection.filter((b) => b.status === "pending");
    if (targets.length === 0) return void toast.info("لا توجد حجوزات قيد الانتظار ضمن التحديد");
    await forEach(targets, (b) => api.patch(`/bookings/${b.id}`, { status: "confirmed" }), `تم تأكيد الحجوزات (${targets.length})`);
  };

  const cancelSelected = async () => {
    const open = selection.filter((b) => b.status !== "cancelled");
    const paid = open.filter((b) => b.paidAmount > 0);
    if (paid.length > 0) {
      const list = paid.map((b) => b.reference).join("، ");
      return void toast.warning(`على هذه الحجوزات مبالغ مدفوعة، ألغِ كل واحد منها على حدة لتحديد مصير المبلغ: ${list}`);
    }
    if (open.length === 0) return void toast.info("الحجوزات المحددة ملغاة من قبل");
    await forEach(open, (b) => api.post(`/bookings/${b.id}/cancel`, { refundAmount: 0 }), `تم إلغاء الحجوزات (${open.length})`);
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    await forEach(deleting, (b) => api.del(`/bookings/${b.id}`), deleting.length === 1 ? "تم حذف الحجز" : `تم حذف الحجوزات (${deleting.length})`);
    setDeleting(null);
  };
  const refundOnDelete = (deleting ?? []).reduce((sum, b) => sum + b.paidAmount, 0);

  const exportCsv = async () => {
    setExporting(true);
    try {
      toast.success(`تم تصدير الحجوزات (${await exportBookingsCsv(params)})`);
    } catch (err) {
      toast.error(errorMessage(err, "تعذر تصدير الحجوزات"));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div>
      <div className="mb-6 flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-800">
            <CalendarCheck className="text-primary" aria-hidden /> إدارة الحجوزات
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">تتبع الحجوزات ومواعيد السفر والمدفوعات.</p>
        </div>
        <div className="flex gap-3">
          <Button variant="outline" onClick={() => void exportCsv()} disabled={exporting}>
            {exporting ? <Loader2 className="animate-spin" aria-hidden /> : <Download aria-hidden />} تصدير Excel
          </Button>
          <Button onClick={() => setFormTarget({ kind: "create" })} aria-keyshortcuts="F2">
            <Plus aria-hidden /> حجز جديد (F2)
          </Button>
        </div>
      </div>

      <BookingStats />

      <section className="overflow-hidden rounded-2xl border border-gray-100 bg-card shadow-sm" aria-label="قائمة الحجوزات">
        <BookingFilters
          params={params}
          searchText={searchText}
          onSearchText={setSearchText}
          onChange={(next) => setParams({ ...next, page: 1 })}
          onClear={() => {
            setSearchText("");
            setParams(NO_FILTERS);
          }}
        />

        {selection.length > 0 && (
          <div role="status" className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-100 bg-blue-50 px-6 py-3">
            <span className="text-sm font-bold text-blue-800">عدد الحجوزات المحددة: {selection.length}</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={busy} onClick={() => void confirmSelected()}>
                تأكيد
              </Button>
              <Button variant="outline" size="sm" disabled={busy} onClick={() => void cancelSelected()}>
                إلغاء الحجوزات
              </Button>
              {admin && (
                <Button variant="destructive" size="sm" disabled={busy} onClick={() => setDeleting(selection)}>
                  حذف
                </Button>
              )}
            </div>
          </div>
        )}

        <BookingTable
          bookings={bookings}
          loading={isPending || isFetching}
          sort={params}
          onSort={sortBy}
          selected={ticked}
          onSelect={setTicked}
          onEdit={(booking) => setFormTarget({ kind: "edit", booking })}
          onPay={setPaying}
          onPrint={setPrinting}
          onStatus={(booking, status) => void changeStatus(booking, status)}
          onDelete={admin ? (booking) => setDeleting([booking]) : undefined}
        />

        {data && <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPageChange={(page) => setParams({ page })} />}
      </section>

      <BookingFormDialog target={formTarget} onClose={() => setFormTarget(null)} />
      <BookingPaymentDialog booking={paying} onClose={() => setPaying(null)} />
      <BookingCancelDialog booking={cancelling} onClose={() => setCancelling(null)} />
      {printing && <BookingReceipt booking={printing} onDone={() => setPrinting(null)} />}

      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {deleting?.length === 1 ? `حذف الحجز ${deleting[0].reference}؟` : `حذف الحجوزات المحددة (${deleting?.length ?? 0})؟`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              الحذف نهائي ويشمل المرفقات.
              {refundOnDelete > 0 && ` سيُسجل في المالية استرجاع ${formatMoney(refundOnDelete)} للعميل. للاحتفاظ بالحجز أو برسوم منه، ألغِه بدل حذفه.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>رجوع</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={busy}
              onClick={(e) => {
                // Keep the dialog open until the API answers.
                e.preventDefault();
                void confirmDelete();
              }}
            >
              حذف
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
