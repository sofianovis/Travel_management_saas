"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Download, Loader2, Plus } from "lucide-react";
import { PageTitle } from "@/components/shell/PageTitle";
import { useTranslations } from "use-intl";
import { BranchShown } from "@/components/data/BranchShown";
import { ConfirmDialog, type Confirmation } from "@/components/data/ConfirmDialog";
import { NothingYet } from "@/components/data/NothingYet";
import { Pagination } from "@/components/data/Pagination";
import { useListTop } from "@/components/data/use-list-top";
import { useCan } from "@/components/shell/SessionContext";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api/client";
import { useApiAction, useBookingPage, useInvalidate, type BookingListParams } from "@/lib/api/queries";
import type { Booking, BookingSort, BookingStatus } from "@/lib/api/types";
import { BOOKING_DATE_FIELDS, BOOKING_PAYMENT_STATUSES, BOOKING_PERIODS, BOOKING_SORTS, BOOKING_STATUSES, BOOKING_TYPES } from "@/lib/api/values";
import { isPastEnd, oneOf, pageFrom, replaceQuery, useLastPageFallback, useSearchText } from "@/lib/list-params";
import { isolated } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { editOf } from "@/lib/saving/edit";
import { currentQuestion } from "@/lib/saving/questions";
import { BOOKING_KEYS, exportBookingsCsv, TO_GIVE_BACK } from "./booking-utils";
import { BookingCancelDialog } from "./BookingCancelDialog";
import { BookingFilters } from "./BookingFilters";
import { BookingFormDialog, type BookingFormTarget } from "./BookingFormDialog";
import { BookingPaymentDialog } from "./BookingPaymentDialog";
import { BookingReceipt } from "./BookingReceipt";
import { BookingStats } from "./BookingStats";
import { BookingSortChoice, BookingTable } from "./BookingTable";
import { useBookingFieldNames } from "./use-booking-field-names";
import { cn } from "cn";

/** Reads the table filters from the URL, so a reload or a shared link shows the same view. */
function useListParams(): [BookingListParams, (next: Partial<BookingListParams>) => void] {
  const url = useSearchParams();

  const params: BookingListParams = {
    page: pageFrom(url.get("page")),
    search: url.get("q") ?? "",
    type: oneOf(url.get("type"), BOOKING_TYPES, ""),
    status: oneOf(url.get("status"), BOOKING_STATUSES, ""),
    paymentStatus: oneOf(url.get("payment"), BOOKING_PAYMENT_STATUSES, ""),
    toGiveBack: url.get("payment") === TO_GIVE_BACK ? "yes" : "",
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
    if (p.paymentStatus || p.toGiveBack) qs.set("payment", p.paymentStatus || TO_GIVE_BACK);
    if (p.period) qs.set("period", p.period);
    if (p.period && p.dateField !== "travel") qs.set("by", p.dateField);
    if (p.sort !== "createdAt") qs.set("sort", p.sort);
    if (p.direction !== "desc") qs.set("dir", p.direction);
    if (p.page > 1) qs.set("page", String(p.page));
    replaceQuery(qs);
  };

  return [params, update];
}

const NO_FILTERS: Partial<BookingListParams> = {
  search: "",
  type: "",
  status: "",
  paymentStatus: "",
  toGiveBack: "",
  period: "",
  dateField: "travel",
  page: 1,
};

/** The bookings page: numbers, filters, the paged table and the booking dialogs. */
export function BookingsView() {
  const t = useTranslations("bookings");
  const common = useTranslations("common");
  const can = useCan();
  const money = useMoney();
  const mayDelete = can("record.delete");
  const run = useApiAction();
  const names = useBookingFieldNames();
  const invalidate = useInvalidate();
  const [params, setParams] = useListParams();
  const { data, isFetching, isPending, isError } = useBookingPage(params);
  const bookings = data?.items ?? [];
  const filtered = !!(params.search || params.type || params.status || params.paymentStatus || params.toGiveBack || params.period);
  const [section, toTop] = useListTop();
  /** Shows something else in the list, from its first row. */
  const show = (next: Partial<BookingListParams>) => {
    setParams(next);
    toTop();
  };

  const [searchText, setSearchText] = useSearchText(params.search, (search) => show({ search, page: 1 }));
  useLastPageFallback(data, params.page, (page) => setParams({ page }));

  const [formTarget, setFormTarget] = useState<BookingFormTarget | null>(null);
  const [paying, setPaying] = useState<Booking | null>(null);
  const [cancelling, setCancelling] = useState<Booking | null>(null);
  /** Waiting for a yes: deleting, cancelling several, or reopening. */
  const [asked, setAsked] = useState<Confirmation | null>(null);
  const [printing, setPrinting] = useState<Booking | null>(null);
  const [exporting, setExporting] = useState(false);
  const [busy, setBusy] = useState(false);

  // Ticked rows count only while they are on screen.
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const selection = bookings.filter((b) => ticked.has(b.id));

  // F2 opens a new booking, unless a dialog is already open.
  const dialogOpen = !!(formTarget || paying || cancelling || asked);
  const onShortcut = useEffectEvent((e: KeyboardEvent) => {
    // Any window: the phone's "+" and menu have theirs.
    if (e.key !== "F2" || dialogOpen || currentQuestion() || document.querySelector("[role=dialog],[role=alertdialog]")) return;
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
    show({ sort, direction: same ? (params.direction === "asc" ? "desc" : "asc") : first, page: 1 });
  };

  const changeStatus = async (booking: Booking, status: BookingStatus) => {
    if (status === booking.status) return;
    // Cancelling asks what happens to the money first.
    if (status === "cancelled") return setCancelling(booking);
    if (booking.status !== "cancelled") return void (await saveStatus(booking, status));
    // Reopening is selling again, and gives up what was promised to the customer.
    const { customerBanned, refundDue } = booking;
    const banned = customerBanned && can("banned.accept");
    if (!banned && refundDue <= 0) return void (await saveStatus(booking, status));
    setAsked({
      title: t("reopen.title", { reference: booking.reference }),
      body: [
        banned && t("reopen.banned", { name: isolated(booking.customerName) }),
        refundDue > 0 && t("reopen.promised", { amount: money(refundDue) }),
      ]
        .filter(Boolean)
        .join("\n"),
      action: t("reopen.submit"),
      run: () => saveStatus(booking, status, banned),
    });
  };

  const saveStatus = (booking: Booking, status: BookingStatus, acceptBanned = false) => {
    // Read under another status, by a page minutes old: the person is told before going over it.
    const edit = editOf({ status: booking.status }, { status }, booking);
    if (acceptBanned) edit.changes.acceptBanned = true;
    return run((save) => save.edit(`/bookings/${booking.id}`, edit, names), {
      success: t("messages.statusSaved"),
      invalidate: BOOKING_KEYS,
      inWindow: false,
    });
  };

  /** One request per booking; reports how many failed, with the first reason. */
  const forEach = async (targets: Booking[], request: (booking: Booking) => Promise<unknown>, success: string) => {
    setBusy(true);
    const results = await Promise.allSettled(targets.map(request));
    setBusy(false);
    const failed = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    if (failed.length === 0) toast.success(success);
    else toast.error(t("bulk.failed", { failed: failed.length, total: results.length, reason: errorMessage(failed[0].reason) }));
    setTicked(new Set());
    void invalidate(...BOOKING_KEYS);
  };

  const confirmSelected = async () => {
    // Cancelled bookings are left alone: confirming would silently reopen them.
    const targets = selection.filter((b) => b.status === "pending");
    if (targets.length === 0) return void toast.info(t("bulk.noPending"));
    await forEach(
      targets,
      (b) => api.patch(`/bookings/${b.id}`, { status: "confirmed", base: { status: b.status } }),
      t("bulk.confirmed", { count: targets.length }),
    );
  };

  const cancelSelected = () => {
    const open = selection.filter((b) => b.status !== "cancelled");
    const paid = open.filter((b) => b.paidAmount > 0);
    if (paid.length > 0) {
      const list = paid.map((b) => b.reference).join(common("comma"));
      return void toast.warning(t("bulk.paid", { list }));
    }
    if (open.length === 0) return void toast.info(t("bulk.alreadyCancelled"));
    // Counted in centimes, so decimal prices add up exactly.
    const total = open.reduce((sum, b) => sum + Math.round(b.amount * 100), 0) / 100;
    setAsked({
      title: t("bulk.cancelTitle", { count: open.length }),
      body: t("bulk.cancelBody", { amount: money(total) }),
      action: t("bulk.cancel"),
      run: () =>
        forEach(
          open,
          (b) => api.post(`/bookings/${b.id}/cancel`, { refundAmount: 0, paidAmount: b.paidAmount }),
          t("bulk.cancelled", { count: open.length }),
        ),
    });
  };

  const deleteSelected = () => {
    const paid = selection.filter((b) => b.everPaid);
    if (paid.length > 0) {
      const list = paid.map((b) => b.reference).join(common("comma"));
      return void toast.warning(t("bulk.notDeletable", { list }));
    }
    askDelete(selection);
  };

  /** One row, or the ticked ones. */
  const askDelete = (targets: Booking[]) => {
    const [only] = targets;
    const one = targets.length === 1;
    setAsked({
      title: one ? t("delete.one", { reference: only.reference }) : t("delete.many", { count: targets.length }),
      body: t("delete.body"),
      action: common("delete"),
      run: () => forEach(targets, (b) => api.del(`/bookings/${b.id}`), one ? t("messages.deleted") : t("bulk.deleted", { count: targets.length })),
    });
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      toast.success(t("messages.exported", { count: await exportBookingsCsv(params) }));
    } catch (err) {
      toast.error(errorMessage(err, t("messages.exportFailed")));
    } finally {
      setExporting(false);
    }
  };

  const exportButton = can("list.export") && (
    <Button variant="outline" onClick={() => void exportCsv()} disabled={exporting}>
      {exporting ? <Loader2 className="animate-spin" aria-hidden /> : <Download aria-hidden />} {t("export")}
    </Button>
  );

  return (
    <div>
      {/* On phones: the name of the page is in the top bar, "new" behind the "+", the export with the filters. */}
      <div className="mb-3 flex flex-col items-start justify-between gap-4 md:mb-6 md:flex-row md:items-center">
        <div>
          <PageTitle page="bookings" />
          <p className="mt-1 text-sm text-muted-foreground max-md:hidden">{t("subtitle")}</p>
          <BranchShown />
        </div>
        <div className="flex flex-wrap gap-3 max-md:hidden">
          {exportButton}
          <Button onClick={() => setFormTarget({ kind: "create" })} aria-keyshortcuts="F2">
            <Plus aria-hidden /> {t("new")} <span className="font-normal max-lg:hidden">(F2)</span>
          </Button>
        </div>
      </div>

      <BookingStats />

      <section ref={section} className="overflow-clip rounded-2xl border border-gray-100 bg-card shadow-sm" aria-label={t("list")}>
        <BookingFilters
          params={params}
          searchText={searchText}
          onSearchText={setSearchText}
          onChange={(next) => show({ ...next, page: 1 })}
          onClear={() => {
            setSearchText("");
            show(NO_FILTERS);
          }}
        >
          <div className="flex flex-wrap gap-2 md:hidden">
            <BookingSortChoice sort={params} onSort={sortBy} />
            {exportButton}
          </div>
        </BookingFilters>

        {/* What the keyboard goes to is not left under the bar below. */}
        <div className={cn(selection.length > 0 && "[&_tbody_:is(a,button,input)]:scroll-mb-32 md:[&_tbody_:is(a,button,input)]:scroll-mb-20")}>
          <BookingTable
            bookings={bookings}
            total={data?.total}
            loading={isPending || isFetching || isPastEnd(data)}
            failed={isError}
            empty={
              filtered ? (
                t("table.empty")
              ) : (
                <NothingYet text={t("table.nothingYet")}>
                  <Button onClick={() => setFormTarget({ kind: "create" })}>
                    <Plus aria-hidden /> {t("new")}
                  </Button>
                </NothingYet>
              )
            }
            sort={params}
            onSort={sortBy}
            selected={ticked}
            onSelect={setTicked}
            onEdit={(booking) => setFormTarget({ kind: "edit", booking })}
            onPay={setPaying}
            onPrint={setPrinting}
            onStatus={(booking, status) => void changeStatus(booking, status)}
            onCancel={setCancelling}
            onDelete={mayDelete ? (booking) => askDelete([booking]) : undefined}
          />
        </div>

        {/* In view while rows are ticked, at the foot of the list: the rows do not move, and the column names stay above them. */}
        {selection.length > 0 && (
          <div
            role="status"
            className="sticky bottom-(--bottom-bar) z-10 flex flex-wrap items-center justify-between gap-3 border-t border-blue-100 bg-blue-50 px-4 py-3 md:px-6"
          >
            <span className="text-sm font-bold text-blue-800">{t("bulk.selected", { count: selection.length })}</span>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" disabled={busy} onClick={() => void confirmSelected()}>
                {t("bulk.confirm")}
              </Button>
              <Button variant="outline" size="sm" disabled={busy} onClick={cancelSelected}>
                {t("bulk.cancel")}
              </Button>
              {mayDelete && (
                <Button variant="destructive" size="sm" disabled={busy} onClick={deleteSelected}>
                  {common("delete")}
                </Button>
              )}
            </div>
          </div>
        )}

        {data && <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPageChange={(page) => show({ page })} />}
      </section>

      <BookingFormDialog target={formTarget} onClose={() => setFormTarget(null)} />
      <BookingPaymentDialog booking={paying} onClose={() => setPaying(null)} />
      <BookingCancelDialog booking={cancelling} onClose={() => setCancelling(null)} />
      {printing && <BookingReceipt booking={printing} onDone={() => setPrinting(null)} />}

      <ConfirmDialog asked={asked} onClose={() => setAsked(null)} />
    </div>
  );
}
