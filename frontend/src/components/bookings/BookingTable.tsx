"use client";

import { CardCell, CardRow, CardSort, CardTable, CardTableBody, CardTableHeader, CardTableStatus } from "@/components/data/CardTable";
import { Day } from "@/components/data/Day";
import { PhoneLink } from "@/components/data/PhoneLink";
import { CustomerLink } from "@/components/customers/CustomerLink";
import { Ban, Edit2, MessageCircle, Paperclip, Printer, Trash2, Wallet } from "lucide-react";
import { useTranslations } from "use-intl";
import { SortHead } from "@/components/data/SortHead";
import { DueLines } from "@/components/payments/DueLines";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TableHead } from "@/components/ui/table";
import type { BookingListParams } from "@/lib/api/queries";
import type { Booking, BookingSort, BookingStatus } from "@/lib/api/types";
import { BOOKING_STATUSES } from "@/lib/api/values";
import { openFile } from "@/lib/files";
import { isolated } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { useOptions } from "@/lib/i18n/use-options";
import { cn } from "cn";
import { BookingTypeIcon, PaymentBadge, STATUS_STYLE, feeOf, isUrgent, remainingOf, useReminderUrl } from "./booking-utils";

const COLUMNS = 9;
/** The first column to go when a small laptop has no room for all of them. */
const AGENT_COLUMN = "@min-[60rem]:@max-[66rem]:hidden";

/** What can be done with a row; the page opens the matching dialog. */
export interface BookingRowActions {
  onEdit: (booking: Booking) => void;
  onPay: (booking: Booking) => void;
  onPrint: (booking: Booking) => void;
  onStatus: (booking: Booking, status: BookingStatus) => void;
  onCancel: (booking: Booking) => void;
  /** Left out for users who may not delete (the 'record.delete' right). */
  onDelete?: (booking: Booking) => void;
}

/** One page of bookings. Rows leaving within two days and not settled are tinted red. */
export function BookingTable({
  bookings,
  loading,
  failed,
  sort,
  onSort,
  selected,
  onSelect,
  ...actions
}: {
  bookings: Booking[];
  loading: boolean;
  failed: boolean;
  sort: Pick<BookingListParams, "sort" | "direction">;
  onSort: (sort: BookingSort) => void;
  /** Ids ticked for the bulk actions. */
  selected: ReadonlySet<string>;
  onSelect: (ids: ReadonlySet<string>) => void;
} & BookingRowActions) {
  const t = useTranslations("bookings.table");
  const sorts: ReadonlyArray<{ value: BookingSort; label: string }> = [
    { value: "createdAt", label: t("sortCreated") },
    { value: "date", label: t("travelDate") },
    { value: "customerName", label: t("sortCustomer") },
    { value: "amount", label: t("sortAmount") },
  ];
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
      aria-label={t("selectPage")}
    />
  );

  return (
    <CardTable
      wide
      className="min-h-[400px]"
      toolbar={
        <>
          <label className="flex items-center gap-2 text-sm">
            {selectAll} {t("selectAll")}
          </label>
          <CardSort columns={sorts} sort={sort} onSort={onSort} />
        </>
      }
    >
      <CardTableHeader>
        <TableHead className="ps-6">{selectAll}</TableHead>
        <TableHead>{t("reference")}</TableHead>
        <SortHead column="customerName" label={t("customer")} sort={sort} onSort={onSort} />
        <TableHead>{t("service")}</TableHead>
        <SortHead column="date" label={t("travelDate")} sort={sort} onSort={onSort} />
        <SortHead column="amount" label={t("money")} sort={sort} onSort={onSort} />
        <TableHead>{t("status")}</TableHead>
        <TableHead className={AGENT_COLUMN}>{t("agent")}</TableHead>
        <TableHead className="text-center">{t("actions")}</TableHead>
      </CardTableHeader>
      <CardTableBody>
        {bookings.length === 0 ? (
          <CardTableStatus loading={loading} failed={failed} columns={COLUMNS} rows={6} empty={t("empty")} />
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
  onCancel,
  onDelete,
}: { booking: Booking; loading: boolean; selected: boolean; onToggle: () => void } & BookingRowActions) {
  const t = useTranslations("bookings.row");
  const column = useTranslations("bookings.table");
  const common = useTranslations("common");
  const money = useMoney();
  const options = useOptions();
  const reminderUrl = useReminderUrl();
  const reference = { reference: isolated(b.reference) };
  const urgent = isUrgent(b);
  const remaining = remainingOf(b);
  const cancelled = b.status === "cancelled";
  const fee = feeOf(b);
  const whatsapp = reminderUrl(b);
  const attachment = b.attachmentFile;

  return (
    <CardRow
      data-state={selected ? "selected" : undefined}
      className={cn(loading && "opacity-60", urgent && "bg-red-50 hover:bg-red-100 has-aria-expanded:bg-red-100")}
    >
      <CardCell layout="corner" className="ps-6">
        <Checkbox checked={selected} onCheckedChange={onToggle} aria-label={t("select", reference)} />
      </CardCell>
      <CardCell layout="title">
        <button type="button" onClick={() => onEdit(b)} dir="ltr" className="font-mono text-sm font-bold text-gray-800 hover:underline">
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
      <CardCell label={column("customer")}>
        <CustomerLink id={b.customerId} name={b.customerName} className="as-cards:ms-auto" />
        {b.customerBanned && <p className="text-xs font-bold text-red-700">{t("banned")}</p>}
        <PhoneLink phone={b.phone} name={b.customerName} className="mt-0.5 as-cards:ms-auto" />
      </CardCell>
      <CardCell label={column("service")}>
        <div className="flex items-center gap-2">
          <BookingTypeIcon type={b.type} />
          <div>
            <p className="font-medium text-gray-700">{b.destination || "—"}</p>
            {b.provider && <p className="mt-0.5 text-xs text-gray-600">{b.provider}</p>}
          </div>
        </div>
      </CardCell>
      <CardCell label={column("travelDate")} className="text-gray-600">
        <Day date={b.date} />
        {urgent && <p className="text-xs font-bold text-red-700">{t("soon")}</p>}
      </CardCell>
      <CardCell label={column("money")}>
        <p className="mb-1 font-bold text-gray-900">{money(b.amount)}</p>
        {cancelled ? (
          <>
            {b.refundDue > 0 && <p className="text-xs font-bold text-orange-700">{t("toGiveBack", { amount: money(b.refundDue) })}</p>}
            {fee > 0 && <p className="text-xs text-gray-600">{t("fee", { amount: money(fee) })}</p>}
          </>
        ) : (
          <>
            <PaymentBadge status={b.paymentStatus} />
            {b.paymentStatus === "partial" && <p className="mt-1 text-xs font-bold text-gray-700">{t("due", { amount: money(remaining) })}</p>}
            <DueLines late={b.late} next={b.next} remaining={remaining} />
          </>
        )}
        {b.pendingAmount > 0 && <p className="mt-1 text-xs font-medium text-orange-700">{t("pending", { amount: money(b.pendingAmount) })}</p>}
      </CardCell>
      <CardCell label={column("status")}>
        <Select value={b.status} onValueChange={(value) => onStatus(b, value as BookingStatus)}>
          <SelectTrigger size="sm" aria-label={t("status", reference)} className={cn("rounded-full text-xs font-bold", STATUS_STYLE[b.status])}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options("bookingStatus", BOOKING_STATUSES).map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </CardCell>
      <CardCell label={column("agent")} className={cn("text-xs text-gray-600", AGENT_COLUMN)}>
        {b.createdBy?.name ?? "—"}
      </CardCell>
      <CardCell layout="actions">
        <div className="flex items-center justify-center gap-1 as-cards:flex-wrap">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => onPay(b)}
            // Nothing to receive, and no payment to read again.
            disabled={remaining <= 0 && !b.everPaid}
            aria-label={t("payments", reference)}
            title={t("paymentsTitle")}
            className="hover:bg-green-50 hover:text-green-700"
          >
            <Wallet aria-hidden />
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={() => onEdit(b)} aria-label={t("edit", reference)} title={common("edit")}>
            <Edit2 aria-hidden />
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={() => onPrint(b)} aria-label={t("print", reference)} title={t("printTitle")}>
            <Printer aria-hidden />
          </Button>
          {whatsapp && (
            <Button variant="ghost" size="icon-sm" asChild className="hover:bg-green-50 hover:text-green-700">
              <a
                href={whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t("remind", { name: b.customerName })}
                title={t("remindTitle")}
              >
                <MessageCircle aria-hidden />
              </a>
            </Button>
          )}
          {attachment && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => void openFile(attachment)}
              aria-label={t("openFile", { name: attachment.originalName })}
              title={t("openFileTitle")}
            >
              <Paperclip aria-hidden />
            </Button>
          )}
          {/* A booking money was recorded on stays in the history: it is cancelled, not deleted. */}
          {onDelete && !b.everPaid ? (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => onDelete(b)}
              aria-label={t("delete", reference)}
              title={common("delete")}
              className="hover:bg-red-50 hover:text-red-600"
            >
              <Trash2 aria-hidden />
            </Button>
          ) : (
            !cancelled && (
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => onCancel(b)}
                aria-label={t("cancel", reference)}
                title={t("cancelTitle")}
                className="hover:bg-red-50 hover:text-red-600"
              >
                <Ban aria-hidden />
              </Button>
            )
          )}
        </div>
      </CardCell>
    </CardRow>
  );
}
