"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle, Loader2, UserPlus } from "lucide-react";
import { useLocale, useTranslations } from "use-intl";
import { CustomerPicker } from "@/components/form/CustomerPicker";
import { Latest } from "@/components/form/Latest";
import { SelectField } from "@/components/form/SelectField";
import { QuickCustomer } from "@/components/customers/QuickCustomer";
import { CashNotice } from "@/components/payments/CashNotice";
import { PaymentSaved } from "@/components/payments/PaymentSaved";
import { useCan } from "@/components/shell/SessionContext";
import { TextField } from "@/components/form/TextField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogCancel, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { FieldGroup, FieldLegend, FieldSet } from "@/components/ui/field";
import { useTyped } from "@/components/ui/window-guard";
import { api, ApiError } from "@/lib/api/client";
import { useApiAction } from "@/lib/api/queries";
import type { Booking, Customer, WithReceipt } from "@/lib/api/types";
import { BOOKING_TYPES, OPEN_BOOKING_STATUSES, PAYMENT_METHODS } from "@/lib/api/values";
import { businessToday, isolated, isolatedDay } from "@/lib/format";
import { BLACKLIST_TAG } from "@/lib/forms/customer";
import {
  askedOnly,
  bookingSchema,
  emptyBooking,
  hasReturnDate,
  isFullyPaid,
  toBookingFormValues,
  toBookingPayload,
  TOGETHER,
  type BookingFormValues,
} from "@/lib/forms/booking";
import { usableDay } from "@/lib/forms/typed";
import { westernDigits } from "@/lib/forms/typed";
import { useMoney } from "@/lib/i18n/use-money";
import { useOptions } from "@/lib/i18n/use-options";
import { payBeforeProblem } from "@/lib/payments/due";
import { editOf } from "@/lib/saving/edit";
import type { Save } from "@/lib/saving/save";
import { BOOKING_KEYS } from "./booking-utils";
import { useBookingFieldNames } from "./use-booking-field-names";
import { BookingAttachment } from "./BookingAttachment";

/** `customer`: whose booking it is, already chosen. */
export type BookingFormTarget = { kind: "create"; customer?: BookingCustomer } | { kind: "edit"; booking: Booking };

type BookingCustomer = Pick<Customer, "id" | "name" | "phone" | "tags">;
const isBanned = (customer: Pick<Customer, "tags">) => customer.tags.includes(BLACKLIST_TAG);

type SavedBooking = Booking & WithReceipt;

/**
 * Creates or edits a booking. One made with a payment offers its receipt;
 * payments of an existing booking have their own dialog.
 */
export function BookingFormDialog({ target, onClose }: { target: BookingFormTarget | null; onClose: () => void }) {
  const t = useTranslations("bookings.form");
  const [saved, setSaved] = useState<SavedBooking | null>(null);
  const close = () => {
    onClose();
    setSaved(null);
  };
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent
        // Escape closes the customer suggestions first, then the dialog.
        onEscapeKeyDown={(e) => {
          if (document.activeElement?.getAttribute("aria-expanded") === "true") e.preventDefault();
        }}
        className={saved ? "sm:max-w-md" : "flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl"}
      >
        {/* Keyed so every opening starts from that booking's saved values. */}
        {target?.kind === "edit" && (
          <Latest
            key={target.booking.id}
            title={t("edit", { reference: target.booking.reference })}
            read={() => api.get<Booking>(`/bookings/${target.booking.id}`)}
          >
            {(booking) => <BookingForm target={{ kind: "edit", booking }} onDone={close} />}
          </Latest>
        )}
        {target?.kind === "create" &&
          (saved?.receipt ? (
            <PaymentSaved
              booked
              receipt={saved.receipt}
              customerName={saved.customerName}
              phone={saved.phone || saved.customerPhone}
              onClose={close}
            />
          ) : (
            <BookingForm target={target} onDone={close} onPaid={setSaved} />
          ))}
      </DialogContent>
    </Dialog>
  );
}

/** The search box takes a name or a phone: a number typed there is not somebody's name. */
function typedPerson(text: string, phone: string) {
  const number = westernDigits(text).trim();
  return /^[+\d\s().-]{6,}$/.test(number) ? { name: "", phone: phone || number } : { name: text, phone };
}

const UPPER = (value: string) => value.toUpperCase();

function BookingForm({
  target,
  onDone,
  onPaid,
}: {
  target: BookingFormTarget;
  onDone: () => void;
  /** A new booking saved with a payment: its receipt is offered. */
  onPaid?: (booking: SavedBooking) => void;
}) {
  const t = useTranslations();
  const money = useMoney();
  const options = useOptions();
  const editing = target.kind === "edit" ? target.booking : null;
  const chosen = target.kind === "create" ? target.customer : undefined;
  const cancelled = editing?.status === "cancelled";
  const [uploading, setUploading] = useState(false);
  const run = useApiAction();
  const names = useBookingFieldNames();
  // Without the right, the cost is neither shown nor sent (a new booking keeps 0).
  const can = useCan();
  const seeCost = can("booking.cost");
  const mayExtend = can("payment.extend");
  const payRules = useMemo(
    () => ({ today: businessToday(), before: editing && { payBefore: editing.payBefore ?? "", date: editing.date ?? "" }, mayExtend }),
    [editing, mayExtend],
  );

  const form = useForm({
    resolver: useMemo((): Resolver<BookingFormValues> => {
      const check = zodResolver(bookingSchema(payRules));
      return (values, context, options) => check(askedOnly(values), context, options);
    }, [payRules]),
    defaultValues: editing
      ? toBookingFormValues(editing)
      : {
          ...emptyBooking,
          ...(seeCost ? {} : { cost: "0" }),
          ...(chosen && { customerId: chosen.id, customerName: chosen.name, phone: chosen.phone ?? "" }),
        },
    mode: "onTouched",
  });
  const { control, setValue, formState } = form;
  useTyped(formState.isDirty || uploading, formState.isSubmitting);
  const [type, customerId, customerName, phone, pnr, cost, amount, paidAmount, typedDate, returnDate, payBefore, status, method] = useWatch({
    control,
    name: [
      "type",
      "customerId",
      "customerName",
      "phone",
      "pnr",
      "cost",
      "amount",
      "paidAmount",
      "date",
      "returnDate",
      "payBefore",
      "status",
      "paymentMethod",
    ],
  });
  // A cancelled booking given a status runs again: its cost of before comes back, unless another one is typed.
  const reopening = cancelled && status !== "";
  const costBack = reopening && editing?.costBeforeCancel != null && Number(cost) === editing.cost ? editing.costBeforeCancel : null;

  // Banned customers, as far as this window knows: those picked in it, the booking's own, and one the API refused.
  const [banned, setBanned] = useState<ReadonlySet<string>>(
    new Set(chosen && isBanned(chosen) ? [chosen.id] : editing?.customerBanned && editing.customerId !== null ? [editing.customerId] : []),
  );
  const [acceptedFor, setAcceptedFor] = useState("");
  /** The number the linked customer brought: it leaves with them. One typed by hand stays. */
  const theirPhone = useRef(chosen?.phone ?? editing?.customerPhone ?? null);
  const unlinkCustomer = () => {
    setValue("customerId", "", { shouldDirty: true });
    if (theirPhone.current && phone === theirPhone.current) setValue("phone", "", { shouldDirty: true });
    theirPhone.current = null;
  };
  const chooseCustomer = (customer: BookingCustomer) => {
    theirPhone.current = customer.phone;
    setBanned((before) => {
      const next = new Set(before);
      if (isBanned(customer)) next.add(customer.id);
      else next.delete(customer.id);
      return next;
    });
    setValue("customerId", customer.id, { shouldDirty: true });
    setValue("customerName", customer.name, { shouldDirty: true, shouldValidate: true });
    setValue("phone", customer.phone ?? "", { shouldDirty: true, shouldValidate: true });
  };
  /** A new customer file is being typed: the booking waits for it. */
  const [newFile, setNewFile] = useState(false);
  // Selling to them needs a manager's word; a booking already running is still edited and paid by everyone.
  const selling = !editing || reopening || customerId !== (editing.customerId ?? "");
  const bannedSale = selling && customerId !== "" && banned.has(customerId);
  const accepted = can("banned.accept") && acceptedFor === customerId;

  const date = usableDay(typedDate);
  const nights = nightsBetween(date, usableDay(returnDate));

  // A new booking with a PNR is confirmed, until staff choose the status themselves.
  const [statusChosen, setStatusChosen] = useState(false);
  const hasPnr = pnr.trim() !== "";
  useEffect(() => {
    if (!editing && !statusChosen) setValue("status", hasPnr ? "confirmed" : "pending", { shouldDirty: true });
  }, [editing, statusChosen, hasPnr, setValue]);

  const onSubmit = form.handleSubmit(async (values) => {
    const payload = toBookingPayload(values, editing !== null, seeCost);
    const acceptBanned = bannedSale && accepted ? { acceptBanned: true } : {};
    const send = async (save: Save): Promise<(Booking & Partial<WithReceipt>) | null> => {
      try {
        if (!editing) return await save.post<SavedBooking>("/bookings", { ...payload, ...acceptBanned });
        const edit = editOf(toBookingPayload(toBookingFormValues(editing), true, seeCost), payload, editing, TOGETHER);
        return await save.edit<Booking>(`/bookings/${editing.id}`, { ...edit, changes: { ...edit.changes, ...acceptBanned } }, names);
      } catch (error) {
        // Banned since this window read the customer: the notice asks for a manager's word.
        if (error instanceof ApiError && (error.body as { code?: unknown } | null)?.code === "customer_banned")
          setBanned((before) => new Set([...before, values.customerId]));
        throw error;
      }
    };
    const paidNow = !editing && Number(payload.paidAmount) > 0;
    const result = await run(send, {
      success: editing ? t("bookings.messages.saved") : paidNow ? undefined : t("bookings.messages.created"),
      invalidate: BOOKING_KEYS,
      fallback: t("bookings.messages.saveFailed"),
    });
    // The window then says it was saved, with the receipt.
    if (paidNow && result.ok && result.data?.receipt) onPaid?.({ ...result.data, receipt: result.data.receipt });
    // On a refusal the dialog stays open with what was typed.
    else if (result.over) onDone();
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogHeader className="shrink-0 border-b bg-muted/50 p-6 pe-12">
        <DialogTitle className="text-xl font-bold">
          {editing ? t("bookings.form.edit", { reference: editing.reference }) : t("bookings.form.create")}
        </DialogTitle>
        <DialogDescription className="text-xs">{t("bookings.form.description")}</DialogDescription>
      </DialogHeader>

      <div className="relative min-h-0 flex-1 overflow-y-auto p-6">
        <FieldGroup>
          <FieldSet>
            <FieldLegend>{t("bookings.form.customer")}</FieldLegend>
            {newFile ? (
              <QuickCustomer
                payer={null}
                start={typedPerson(customerName, phone)}
                onCancel={() => setNewFile(false)}
                onCreated={(customer) => {
                  setNewFile(false);
                  chooseCustomer(customer);
                }}
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start md:col-span-2">
                  <div className="flex-1">
                    <CustomerPicker
                      required
                      label={t("bookings.form.customer")}
                      name={customerName}
                      linked={customerId !== ""}
                      error={formState.errors.customerName}
                      onNameChange={(name) => setValue("customerName", name, { shouldDirty: true, shouldValidate: formState.isSubmitted })}
                      onPick={chooseCustomer}
                      onUnlink={unlinkCustomer}
                    />
                  </div>
                  {customerId === "" && (
                    <Button type="button" variant="outline" className="h-10 sm:mt-8" onClick={() => setNewFile(true)}>
                      <UserPlus aria-hidden /> {t("bookings.form.newCustomer")}
                    </Button>
                  )}
                </div>
                <TextField
                  control={control}
                  name="phone"
                  label={t("bookings.form.phone")}
                  type="tel"
                  dir="ltr"
                  placeholder="055..."
                  autoComplete="off"
                />
              </div>
            )}
            {bannedSale && (
              <div role="alert" className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                <p className="font-bold">{t("bookings.banned.title", { name: isolated(customerName) })}</p>
                {can("banned.accept") ? (
                  <label className="flex cursor-pointer items-start gap-2">
                    <Checkbox
                      className="mt-0.5 bg-white"
                      checked={accepted}
                      onCheckedChange={(checked) => setAcceptedFor(checked === true ? customerId : "")}
                    />
                    {t("bookings.banned.accept")}
                  </label>
                ) : (
                  <p>{t("bookings.banned.refused")}</p>
                )}
              </div>
            )}
          </FieldSet>

          <FieldSet>
            <FieldLegend>{t("bookings.form.details")}</FieldLegend>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <SelectField control={control} name="type" label={t("bookings.form.type")} options={options("bookingType", BOOKING_TYPES)} />
              <TextField
                control={control}
                name="destination"
                required
                label={type === "hotel" ? t("bookings.form.hotel") : t("bookings.form.destination")}
                placeholder={t("bookings.form.destinationHint")}
              />
              <TextField control={control} name="provider" label={t("bookings.form.provider")} placeholder={t("bookings.form.providerHint")} />
              <TextField
                control={control}
                name="date"
                label={type === "hotel" ? t("bookings.form.arrival") : t("bookings.form.travelDate")}
                type="date"
              />
              {hasReturnDate(type) && (
                <TextField
                  control={control}
                  name="returnDate"
                  label={type === "hotel" ? t("bookings.form.checkout") : t("bookings.form.returnDate")}
                  type="date"
                  min={date || undefined}
                  description={type === "hotel" && nights ? t("bookings.form.nights", { count: nights }) : undefined}
                />
              )}
              <TextField control={control} name="pnr" label={t("bookings.form.pnr")} dir="ltr" placeholder="X7B9K" normalize={UPPER} />
              <SelectField
                control={control}
                name="status"
                label={t("bookings.form.status")}
                onChange={() => setStatusChosen(true)}
                options={options("bookingStatus", OPEN_BOOKING_STATUSES)}
                emptyLabel={cancelled ? t("labels.bookingStatus.cancelled") : undefined}
                description={
                  !cancelled
                    ? undefined
                    : !reopening
                      ? t("bookings.form.reopen")
                      : editing.refundDue > 0 && (
                          <span className="text-orange-700">{t("bookings.reopen.promised", { amount: money(editing.refundDue) })}</span>
                        )
                }
              />
              <TextField
                control={control}
                name="passengers"
                label={t("bookings.form.passengers")}
                placeholder={t("bookings.form.passengersHint")}
                className="md:col-span-2"
              />
            </div>
          </FieldSet>

          <FieldSet>
            <FieldLegend>{t("bookings.form.money")}</FieldLegend>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {seeCost && (
                <TextField
                  control={control}
                  name="cost"
                  required
                  label={t("bookings.form.cost")}
                  amount="words"
                  description={costBack !== null ? t("bookings.form.costBack", { amount: money(costBack) }) : undefined}
                />
              )}
              <TextField
                control={control}
                name="amount"
                required
                label={t("bookings.form.amount")}
                amount="words"
                description={editing && editing.paidAmount > 0 ? t("bookings.form.paidSoFar", { amount: money(editing.paidAmount) }) : undefined}
              />
              {seeCost && <Profit cost={costBack !== null ? String(costBack) : cost} amount={amount} />}
              {!editing && (
                <>
                  <TextField
                    control={control}
                    name="paidAmount"
                    label={t("bookings.form.paid")}
                    amount="words"
                    addon={
                      <Button
                        type="button"
                        variant="outline"
                        className="h-10"
                        onClick={() => setValue("paidAmount", amount, { shouldDirty: true, shouldValidate: true })}
                      >
                        {t("bookings.form.fullAmount")}
                      </Button>
                    }
                  />
                  {Number(paidAmount) > 0 && (
                    <SelectField
                      control={control}
                      name="paymentMethod"
                      label={t("payments.method")}
                      options={options("paymentMethod", PAYMENT_METHODS)}
                    />
                  )}
                </>
              )}
              {!isFullyPaid({ amount, paidAmount }) && (
                <TextField
                  control={control}
                  name="payBefore"
                  label={t("bookings.form.payBefore")}
                  type="date"
                  min={payRules.today}
                  description={
                    payBeforeProblem({ payBefore, date }, payRules.before, payRules.today) === "afterTrip"
                      ? mayExtend && <span className="text-orange-700">{t("bookings.form.payBeforeExtended")}</span>
                      : payBefore
                        ? undefined
                        : date
                          ? t("bookings.form.payBeforeHelp", { date: isolatedDay(date) })
                          : t("bookings.form.payBeforeNone")
                  }
                />
              )}
            </div>
            {!editing && Number(paidAmount) > 0 && method === "Cash" && <CashNotice />}
          </FieldSet>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <BookingAttachment
              initial={editing?.attachmentFile ?? null}
              onChange={(fileId) => setValue("attachmentFileId", fileId, { shouldDirty: true })}
              onUploadingChange={setUploading}
            />
            <TextField control={control} name="notes" label={t("bookings.form.notes")} placeholder={t("bookings.form.notesHint")} />
          </div>
        </FieldGroup>
      </div>

      <DialogFooter className="m-0 shrink-0 border-t bg-card p-4">
        <DialogCancel />
        <Button type="submit" disabled={formState.isSubmitting || uploading || newFile || (bannedSale && !accepted)}>
          {formState.isSubmitting ? <Loader2 className="animate-spin" aria-hidden /> : <CheckCircle aria-hidden />}
          {editing ? t("common.saveChanges") : t("bookings.form.submit")}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Nights between check-in and check-out; undefined until both are valid. */
function nightsBetween(from: string, to: string): number | undefined {
  const nights = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
  return nights > 0 ? nights : undefined;
}

/** Expected profit under the two prices, once both are known; red when selling below cost. */
function Profit({ cost, amount }: { cost: string; amount: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const money = useMoney();
  const price = Number(amount);
  const profit = price - Number(cost);
  if (!(price > 0) || Number.isNaN(profit)) return <div className="hidden md:block" />;
  // No cost, or 0: the whole price would pass for a profit.
  if (!(Number(cost) > 0)) return <p className="self-end px-3 py-2 text-xs text-muted-foreground">{t("bookings.form.noCost")}</p>;
  return (
    <div
      className={
        profit < 0
          ? "self-end rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-red-700"
          : "self-end rounded-lg border border-green-100 bg-green-50 px-3 py-2 text-green-700"
      }
    >
      <p className="text-xs">{profit < 0 ? t("bookings.form.loss") : t("bookings.form.profit")}</p>
      <p className="font-bold">
        {money(Math.abs(profit))}{" "}
        <span className="text-xs font-normal">
          ({t("common.percent", { value: ((profit / price) * 100).toLocaleString(locale, { maximumFractionDigits: 1 }) })})
        </span>
      </p>
    </div>
  );
}
