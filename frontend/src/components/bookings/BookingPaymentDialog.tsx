"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { SelectField } from "@/components/form/SelectField";
import { TextField } from "@/components/form/TextField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api/client";
import { useApiAction } from "@/lib/api/queries";
import type { Booking } from "@/lib/api/types";
import { paymentSchema, type PaymentFormValues } from "@/lib/forms/booking";
import { formatMoney } from "@/lib/format";
import { PAYMENT_METHOD_OPTIONS } from "@/lib/labels";
import { BOOKING_KEYS, remainingOf } from "./booking-utils";

type Direction = "payment" | "refund";

/** Records money received on a booking, or given back to the customer. */
export function BookingPaymentDialog({ booking, onClose }: { booking: Booking | null; onClose: () => void }) {
  return (
    <Dialog open={booking !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">{booking && <Payment key={booking.id} booking={booking} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

function Payment({ booking, onDone }: { booking: Booking; onDone: () => void }) {
  const due = remainingOf(booking);
  const [direction, setDirection] = useState<Direction>(due > 0 ? "payment" : "refund");

  return (
    <>
      <DialogHeader>
        <DialogTitle>مدفوعات الحجز {booking.reference}</DialogTitle>
        <DialogDescription>{booking.customerName}</DialogDescription>
      </DialogHeader>

      <dl className="grid grid-cols-3 gap-2 rounded-xl bg-muted p-3 text-center text-sm">
        <Amount label="السعر" value={booking.amount} />
        <Amount label="المدفوع" value={booking.paidAmount} />
        <Amount label="المتبقي" value={due} strong />
      </dl>

      <Tabs value={direction} onValueChange={(value) => setDirection(value as Direction)}>
        <TabsList className="w-full">
          <TabsTrigger value="payment" disabled={due <= 0}>
            استلام دفعة
          </TabsTrigger>
          <TabsTrigger value="refund" disabled={booking.paidAmount <= 0}>
            استرجاع للعميل
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Keyed: each direction starts from its own amount and limit. */}
      <MoneyForm key={direction} booking={booking} direction={direction} max={direction === "payment" ? due : booking.paidAmount} onDone={onDone} />
    </>
  );
}

function MoneyForm({ booking, direction, max, onDone }: { booking: Booking; direction: Direction; max: number; onDone: () => void }) {
  const run = useApiAction();
  const refund = direction === "refund";
  const { control, handleSubmit, setValue, formState } = useForm<PaymentFormValues>({
    resolver: zodResolver(
      paymentSchema(max, refund ? `لا يمكن استرجاع أكثر من المدفوع (${formatMoney(max)})` : `المبلغ يتجاوز المتبقي (${formatMoney(max)})`),
    ),
    defaultValues: { amount: "", method: booking.paymentMethod ?? "Cash" },
  });

  const onSubmit = handleSubmit(async ({ amount, method }) => {
    const result = await run(() => api.post(`/bookings/${booking.id}/payments`, { direction, amount: Number(amount), method }), {
      success: refund ? "تم تسجيل الاسترجاع" : "تم تسجيل الدفعة",
      invalidate: BOOKING_KEYS,
    });
    if (result.ok) onDone();
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <TextField
        control={control}
        name="amount"
        label={refund ? "المبلغ المُرجع" : "المبلغ المستلم الآن"}
        inputMode="decimal"
        dir="ltr"
        placeholder="0"
        autoComplete="off"
        autoFocus
        addon={
          <Button
            type="button"
            variant="outline"
            className="h-10"
            onClick={() => setValue("amount", String(max), { shouldDirty: true, shouldValidate: true })}
          >
            {refund ? "كل المدفوع" : "كل المتبقي"}
          </Button>
        }
      />
      <SelectField control={control} name="method" label={refund ? "طريقة الاسترجاع" : "طريقة الدفع"} options={PAYMENT_METHOD_OPTIONS} />
      <p className="text-xs text-muted-foreground">تُسجل العملية بتاريخ اليوم في المالية وفي صندوقك المفتوح.</p>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          إلغاء
        </Button>
        <Button type="submit" variant={refund ? "destructive" : "default"} disabled={formState.isSubmitting}>
          {formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden />}
          {refund ? "تسجيل الاسترجاع" : "تسجيل الدفعة"}
        </Button>
      </DialogFooter>
    </form>
  );
}

function Amount({ label, value, strong = false }: { label: string; value: number; strong?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={strong && value > 0 ? "font-bold text-red-600" : "font-bold"}>{formatMoney(value)}</dd>
    </div>
  );
}
