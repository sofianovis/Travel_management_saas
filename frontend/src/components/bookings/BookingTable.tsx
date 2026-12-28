"use client";

import { useState } from "react";
import {
  CardCell,
  CardSort,
  CardTable,
  CardTableBody,
  CardTableHeader,
  CardTableStatus,
  ShortCardRow,
  type ShortRow,
} from "@/components/data/CardTable";
import { Day } from "@/components/data/Day";
import { PhoneLink } from "@/components/data/PhoneLink";
import { RowAction, RowMenu } from "@/components/data/RowAction";
import { CustomerLink } from "@/components/customers/CustomerLink";
import { Ban, Edit2, MessageCircle, Paperclip, Printer, Trash2, Wallet } from "lucide-react";
import { useTranslations } from "use-intl";
import { SortHead } from "@/components/data/SortHead";
import { DueLines } from "@/components/payments/DueLines";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TableHead } from "@/components/ui/table";
import type { BookingListParams } from "@/lib/api/queries";
import type { Booking, BookingSort, BookingStatus } from "@/lib/api/types";
import { BOOKING_STATUSES } from "@/lib/api/values";
import { openFile } from "@/lib/files";
import { dayFirst, isolated } from "@/lib/format";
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

/** The order of the cards, in place of the column headers. */
export function BookingSortChoice({
  sort,
  onSort,
  className,
}: {
  sort: Pick<BookingListParams, "sort" | "direction">;
  onSort: (sort: BookingSort) => void;
  className?: string;
}) {
  const t = useTranslations("bookings.table");
  const sorts: ReadonlyArray<{ value: BookingSort; label: string }> = [
    { value: "createdAt", label: t("sortCreated") },
    { value: "date", label: t("travelDate") },
    { value: "customerName", label: t("sortCustomer") },
    { value: "amount", label: t("sortAmount") },
  ];
  return <CardSort columns={sorts} sort={sort} onSort={onSort} className={className} />;
}

/** One page of bookings. Rows leaving within two days and not settled are tinted red. */
export function BookingTable({
  bookings,
  total,
  loading,
  failed,
  sort,
  onSort,
  selected,
  onSelect,
  ...actions
}: {
  bookings: Booking[];
  /** On all pages; undefined while it loads. */
  total?: number;
  loading: boolean;
  failed: boolean;
  sort: Pick<BookingListParams, "sort" | "direction">;
  onSort: (sort: BookingSort) => void;
  /** Ids ticked for the bulk actions. */
  selected: ReadonlySet<string>;
  onSelect: (ids: ReadonlySet<string>) => void;
} & BookingRowActions) {
  const t = useTranslations("bookings.table");
  const list = useTranslations("common.list");
  /** On cards, rows are ticked only after asking for it: a press opens them otherwise. */
  const [asked, setAsked] = useState(false);
  const ticking = asked || selected.size > 0;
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
          <p className="text-sm text-gray-600">{total !== undefined && t("count", { count: total })}</p>
          <BookingSortChoice sort={sort} onSort={onSort} className="max-md:hidden" />
          <div className="ms-auto flex items-center gap-3">
            {ticking && (
              <label className="flex min-h-9 items-center gap-2 text-sm">
                {selectAll} {t("selectAll")}
              </label>
            )}
            <Button
              variant="ghost"
              disabled={bookings.length === 0}
              onClick={() => {
                setAsked(!ticking);
                if (ticking) onSelect(new Set());
              }}
              className="h-9 px-3"
            >
              {ticking ? list("stopSelecting") : list("select")}
            </Button>
          </div>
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
      <CardTableBody short>
        {bookings.length === 0 ? (
          <CardTableStatus loading={loading} failed={failed} columns={COLUMNS} rows={6} empty={t("empty")} />
        ) : (
          bookings.map((b) => (
            <BookingRow
              key={b.id}
              booking={b}
              loading={loading}
              selected={selected.has(b.id)}
              ticking={ticking}
              onToggle={() => toggle(b.id)}
              {...actions}
            />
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
  ticking,
  onToggle,
  onEdit,
  onPay,
  onPrint,
  onStatus,
  onCancel,
  onDelete,
}: { booking: Booking; loading: boolean; selected: boolean; ticking: boolean; onToggle: () => void } & BookingRowActions) {
  const t = useTranslations("bookings.row");
  const column = useTranslations("bookings.table");
  const common = useTranslations("common");
  const words = useTranslations("bookings.words");
  const short = useShortBooking();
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
  const row = short(b);
  const mayDelete = onDelete && !b.everPaid;

  return (
    <ShortCardRow
      short={{
        ...row,
        // Warnings about several bookings name them by reference.
        line: ticking ? (
          <>
            <bdi dir="ltr" className="font-mono">
              {b.reference}
            </bdi>{" "}
            · {row.line}
          </>
        ) : (
          row.line
        ),
        tick: ticking ? { on: selected, toggle: onToggle } : undefined,
      }}
      data-state={selected ? "selected" : undefined}
      className={cn(loading && "opacity-60", urgent && "bg-red-50 hover:bg-red-100 has-aria-expanded:bg-red-100")}
    >
      <CardCell layout="corner" className="ps-6 as-cards:hidden">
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
          <RowAction
            icon={<Wallet aria-hidden />}
            word={words("payments")}
            label={t("payments", reference)}
            title={t("paymentsTitle")}
            onClick={() => onPay(b)}
            // Nothing to receive, and no payment to read again.
            disabled={remaining <= 0 && !b.everPaid}
            className="hover:bg-green-50 hover:text-green-700"
          />
          <RowAction
            icon={<Edit2 aria-hidden />}
            word={common("edit")}
            label={t("edit", reference)}
            title={common("edit")}
            onClick={() => onEdit(b)}
          />
          <RowAction
            icon={<Printer aria-hidden />}
            word={words("print")}
            label={t("print", reference)}
            title={t("printTitle")}
            onClick={() => onPrint(b)}
          />
          {whatsapp && (
            <RowAction
              icon={<MessageCircle aria-hidden />}
              word={words("remind")}
              label={t("remind", { name: b.customerName })}
              title={t("remindTitle")}
              href={whatsapp}
              className="hover:bg-green-50 hover:text-green-700"
            />
          )}
          {attachment && (
            <RowAction
              icon={<Paperclip aria-hidden />}
              word={words("file")}
              label={t("openFile", { name: attachment.originalName })}
              title={t("openFileTitle")}
              onClick={() => void openFile(attachment)}
            />
          )}
          {(mayDelete || !cancelled) && (
            <RowMenu label={t("more", reference)}>
              {/* A booking money was recorded on stays in the history: it is cancelled, not deleted. */}
              {mayDelete ? (
                <DropdownMenuItem variant="destructive" onSelect={() => onDelete(b)}>
                  <Trash2 aria-hidden /> {t("delete", reference)}
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem variant="destructive" onSelect={() => onCancel(b)}>
                  <Ban aria-hidden /> {t("cancel", reference)}
                </DropdownMenuItem>
              )}
            </RowMenu>
          )}
        </div>
      </CardCell>
    </ShortCardRow>
  );
}

/** A booking in two lines: who and what is left to pay, then where, when, and since when it is late. */
function useShortBooking(): (booking: Booking) => Omit<ShortRow, "tick"> {
  const t = useTranslations("bookings.short");
  const labels = useTranslations("labels");
  const money = useMoney();
  return (b) => {
    const left = remainingOf(b);
    const strong = (text: string) => <b className="font-bold">{text}</b>;
    const amount =
      b.status === "cancelled"
        ? b.refundDue > 0
          ? strong(t("giveBack", { amount: money(b.refundDue) }))
          : money(b.amount)
        : left > 0
          ? strong(t("left", { amount: money(left) }))
          : money(b.amount);
    const note =
      b.status === "cancelled" ? null : b.late ? (
        <span className="font-bold text-red-700">{t("lateSince", { date: isolated(dayFirst(b.late.since)) })}</span>
      ) : left <= 0 && b.pendingAmount > 0 ? (
        // Paid by a cheque the bank has not paid yet: not settled.
        <span className="font-bold text-orange-700">{t("toCollect")}</span>
      ) : left <= 0 ? (
        <span className="font-medium text-green-700">{labels("bookingPaymentStatus.paid")}</span>
      ) : b.next ? (
        t("before", { date: isolated(dayFirst(b.next.dueOn)) })
      ) : (
        labels(`bookingPaymentStatus.${b.paymentStatus}`)
      );
    return {
      icon: <BookingTypeIcon type={b.type} />,
      title: b.customerName,
      amount,
      line: (
        <>
          {/* The end of a long line is cut: what matters most comes first. */}
          {b.date && <Day date={b.date} />}
          {b.date && (b.status !== "confirmed" || b.destination) && " · "}
          {b.status !== "confirmed" && (
            <b className={b.status === "pending" ? "font-bold text-orange-700" : "font-bold"}>{labels(`bookingStatus.${b.status}`)}</b>
          )}
          {b.status !== "confirmed" && b.destination && " · "}
          {b.destination}
        </>
      ),
      note,
    };
  };
}
