"use client";

import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle, Loader2 } from "lucide-react";
import { CustomerPicker } from "@/components/form/CustomerPicker";
import { SelectField } from "@/components/form/SelectField";
import { TextField } from "@/components/form/TextField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup, FieldLegend, FieldSet } from "@/components/ui/field";
import { api } from "@/lib/api/client";
import { useApiAction } from "@/lib/api/queries";
import type { Booking } from "@/lib/api/types";
import { bookingSchema, emptyBooking, hasReturnDate, toBookingFormValues, toBookingPayload } from "@/lib/forms/booking";
import { formatMoney } from "@/lib/format";
import { BOOKING_TYPE_OPTIONS, OPEN_BOOKING_STATUS_OPTIONS, PAYMENT_METHOD_OPTIONS } from "@/lib/labels";
import { BOOKING_KEYS } from "./booking-utils";
import { BookingAttachment } from "./BookingAttachment";

export type BookingFormTarget = { kind: "create" } | { kind: "edit"; booking: Booking };

/** Creates or edits a booking. Payments of an existing booking have their own dialog. */
export function BookingFormDialog({ target, onClose }: { target: BookingFormTarget | null; onClose: () => void }) {
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        // A click outside must not discard typed data.
        onInteractOutside={(e) => e.preventDefault()}
        // Escape closes the customer suggestions first, then the dialog.
        onEscapeKeyDown={(e) => {
          if (document.activeElement?.getAttribute("aria-expanded") === "true") e.preventDefault();
        }}
        className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl"
      >
        {/* Keyed so every opening starts from that booking's saved values. */}
        {target && <BookingForm key={target.kind === "edit" ? target.booking.id : "new"} target={target} onDone={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

const UPPER = (value: string) => value.toUpperCase();

function BookingForm({ target, onDone }: { target: BookingFormTarget; onDone: () => void }) {
  const editing = target.kind === "edit" ? target.booking : null;
  const cancelled = editing?.status === "cancelled";
  const [uploading, setUploading] = useState(false);
  const run = useApiAction();

  const form = useForm({
    resolver: zodResolver(bookingSchema),
    defaultValues: editing ? toBookingFormValues(editing) : emptyBooking,
    mode: "onTouched",
  });
  const { control, setValue, formState } = form;
  const [type, customerId, customerName, pnr, cost, amount, paidAmount, date, returnDate] = useWatch({
    control,
    name: ["type", "customerId", "customerName", "pnr", "cost", "amount", "paidAmount", "date", "returnDate"],
  });

  // A new booking with a PNR is confirmed, until staff choose the status themselves.
  const statusTouched = formState.dirtyFields.status && formState.touchedFields.status;
  const hasPnr = pnr.trim() !== "";
  useEffect(() => {
    if (!editing && !statusTouched) setValue("status", hasPnr ? "confirmed" : "pending");
  }, [editing, statusTouched, hasPnr, setValue]);

  const onSubmit = form.handleSubmit(async (values) => {
    const payload = toBookingPayload(values, editing !== null);
    const result = await run(() => (editing ? api.patch(`/bookings/${editing.id}`, payload) : api.post<Booking>("/bookings", payload)), {
      success: editing ? "تم حفظ التعديلات" : "تم تسجيل الحجز",
      invalidate: BOOKING_KEYS,
      fallback: "تعذر حفظ الحجز",
    });
    // On a refusal the dialog stays open with what was typed.
    if (result.ok) onDone();
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogHeader className="shrink-0 border-b bg-muted/50 p-6 pe-12">
        <DialogTitle className="text-xl font-bold">{editing ? `تعديل الحجز ${editing.reference}` : "حجز جديد"}</DialogTitle>
        <DialogDescription className="text-xs">بيانات العميل والخدمة والسعر.</DialogDescription>
      </DialogHeader>

      <div className="min-h-0 flex-1 overflow-y-auto p-6">
        <FieldGroup>
          <FieldSet>
            <FieldLegend>العميل</FieldLegend>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="md:col-span-2">
                <CustomerPicker
                  label="العميل"
                  name={customerName}
                  linked={customerId !== ""}
                  error={formState.errors.customerName}
                  onNameChange={(name) => setValue("customerName", name, { shouldDirty: true, shouldValidate: formState.isSubmitted })}
                  onPick={(customer) => {
                    setValue("customerId", customer.id, { shouldDirty: true });
                    setValue("customerName", customer.name, { shouldDirty: true, shouldValidate: true });
                    setValue("phone", customer.phone ?? "", { shouldDirty: true, shouldValidate: true });
                  }}
                  onUnlink={() => setValue("customerId", "", { shouldDirty: true })}
                />
              </div>
              <TextField control={control} name="phone" label="الهاتف / واتساب" type="tel" dir="ltr" placeholder="055..." autoComplete="off" />
            </div>
          </FieldSet>

          <FieldSet>
            <FieldLegend>تفاصيل الحجز</FieldLegend>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <SelectField control={control} name="type" label="نوع الخدمة" options={BOOKING_TYPE_OPTIONS} />
              <TextField control={control} name="destination" label={type === "hotel" ? "الفندق / المدينة" : "الوجهة"} placeholder="مثال: دبي" />
              <TextField control={control} name="provider" label="المزود" placeholder="Air Algérie، Booking..." />
              <TextField control={control} name="date" label={type === "hotel" ? "تاريخ الوصول" : "تاريخ السفر"} type="date" />
              {hasReturnDate(type) && (
                <TextField
                  control={control}
                  name="returnDate"
                  label={type === "hotel" ? "تاريخ المغادرة" : "تاريخ العودة"}
                  type="date"
                  min={date || undefined}
                  description={type === "hotel" ? nightsLabel(date, returnDate) : undefined}
                />
              )}
              <TextField control={control} name="pnr" label="رمز الحجز (PNR)" dir="ltr" placeholder="X7B9K" normalize={UPPER} />
              <SelectField
                control={control}
                name="status"
                label="الحالة"
                options={OPEN_BOOKING_STATUS_OPTIONS}
                emptyLabel={cancelled ? "ملغى" : undefined}
                description={cancelled ? "اختر حالة أخرى لإعادة فتح الحجز." : undefined}
              />
              <TextField
                control={control}
                name="passengers"
                label="المسافرون (اختياري)"
                placeholder="3 بالغين، طفل واحد / أو الأسماء"
                className="md:col-span-2"
              />
            </div>
          </FieldSet>

          <FieldSet>
            <FieldLegend>المالية</FieldLegend>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <TextField control={control} name="cost" label="التكلفة (عليك)" inputMode="decimal" dir="ltr" placeholder="0" />
              <TextField
                control={control}
                name="amount"
                label="سعر البيع (للزبون)"
                inputMode="decimal"
                dir="ltr"
                placeholder="0"
                description={editing && editing.paidAmount > 0 ? `المدفوع حتى الآن: ${formatMoney(editing.paidAmount)}` : undefined}
              />
              <Profit cost={cost} amount={amount} />
              {!editing && (
                <>
                  <TextField
                    control={control}
                    name="paidAmount"
                    label="المبلغ المدفوع الآن (اختياري)"
                    inputMode="decimal"
                    dir="ltr"
                    placeholder="0"
                    addon={
                      <Button
                        type="button"
                        variant="outline"
                        className="h-10"
                        onClick={() => setValue("paidAmount", amount, { shouldDirty: true, shouldValidate: true })}
                      >
                        كامل المبلغ
                      </Button>
                    }
                  />
                  {Number(paidAmount) > 0 && (
                    <SelectField control={control} name="paymentMethod" label="طريقة الدفع" options={PAYMENT_METHOD_OPTIONS} />
                  )}
                </>
              )}
            </div>
          </FieldSet>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <BookingAttachment
              initial={editing?.attachmentFile ?? null}
              onChange={(fileId) => setValue("attachmentFileId", fileId, { shouldDirty: true })}
              onUploadingChange={setUploading}
            />
            <TextField control={control} name="notes" label="ملاحظات (اختياري)" placeholder="طلبات خاصة..." />
          </div>
        </FieldGroup>
      </div>

      <DialogFooter className="m-0 shrink-0 border-t bg-card p-4">
        <Button type="button" variant="outline" onClick={onDone}>
          إلغاء
        </Button>
        <Button type="submit" disabled={formState.isSubmitting || uploading}>
          {formState.isSubmitting ? <Loader2 className="animate-spin" aria-hidden /> : <CheckCircle aria-hidden />}
          {editing ? "حفظ التعديلات" : "تسجيل الحجز"}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** "5 ليالٍ" between check-in and check-out; nothing until both are valid. */
function nightsLabel(from: string, to: string): string | undefined {
  const nights = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
  if (!(nights > 0)) return undefined;
  if (nights === 1) return "ليلة واحدة";
  if (nights === 2) return "ليلتان";
  return `${nights} ${nights <= 10 ? "ليالٍ" : "ليلة"}`;
}

/** Expected profit under the two prices; red when selling below cost. */
function Profit({ cost, amount }: { cost: string; amount: string }) {
  const price = Number(amount);
  const profit = price - Number(cost);
  if (cost.trim() === "" || !(price > 0) || Number.isNaN(profit)) return <div className="hidden md:block" />;
  return (
    <div
      className={
        profit < 0
          ? "self-end rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-red-700"
          : "self-end rounded-lg border border-green-100 bg-green-50 px-3 py-2 text-green-700"
      }
    >
      <p className="text-xs">{profit < 0 ? "خسارة متوقعة" : "الفائدة المتوقعة"}</p>
      <p className="font-bold">
        {formatMoney(Math.abs(profit))} <span className="text-xs font-normal">({((profit / price) * 100).toFixed(1)}%)</span>
      </p>
    </div>
  );
}
