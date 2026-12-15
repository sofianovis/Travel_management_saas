"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { SelectField } from "@/components/form/SelectField";
import { TextField } from "@/components/form/TextField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api } from "@/lib/api/client";
import { useApiAction } from "@/lib/api/queries";
import type { Booking } from "@/lib/api/types";
import { paymentSchema, type PaymentFormValues } from "@/lib/forms/booking";
import { formatMoney } from "@/lib/format";
import { PAYMENT_METHOD_OPTIONS } from "@/lib/labels";
import { cn } from "cn";
import { BOOKING_KEYS } from "./booking-utils";

type Choice = "all" | "part" | "none";

/**
 * Cancels a booking. When money was paid, staff must say what happens to it:
 * refund all, part or nothing (nothing is preselected on purpose).
 */
export function BookingCancelDialog({ booking, onClose }: { booking: Booking | null; onClose: () => void }) {
  return (
    <Dialog open={booking !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">{booking && <Cancel key={booking.id} booking={booking} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

function Cancel({ booking, onDone }: { booking: Booking; onDone: () => void }) {
  const run = useApiAction();
  const paid = booking.paidAmount;
  const [choice, setChoice] = useState<Choice | null>(paid > 0 ? null : "none");
  const { control, handleSubmit, getValues, formState } = useForm<PaymentFormValues>({
    resolver: zodResolver(paymentSchema(paid, `لا يمكن استرجاع أكثر من المدفوع (${formatMoney(paid)})`)),
    defaultValues: { amount: "", method: booking.paymentMethod ?? "Cash" },
  });
  const [busy, setBusy] = useState(false);

  const cancel = async (refundAmount: number, method: string) => {
    setBusy(true);
    const result = await run(() => api.post(`/bookings/${booking.id}/cancel`, { refundAmount, method: refundAmount > 0 ? method : "" }), {
      success: `تم إلغاء الحجز ${booking.reference}`,
      invalidate: BOOKING_KEYS,
    });
    setBusy(false);
    if (result.ok) onDone();
  };

  const submitPart = handleSubmit(({ amount, method }) => cancel(Number(amount), method));
  const submit = () => {
    if (choice === "part") void submitPart();
    else if (choice) void cancel(choice === "all" ? paid : 0, getValues("method"));
  };

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <DialogHeader>
        <DialogTitle>إلغاء الحجز {booking.reference}؟</DialogTitle>
        <DialogDescription>
          {paid > 0
            ? `دفع ${booking.customerName} مبلغ ${formatMoney(paid)}. ما مصير هذا المبلغ؟`
            : `حجز ${booking.customerName}، ولم يُدفع عليه شيء.`}
        </DialogDescription>
      </DialogHeader>

      {paid > 0 && (
        <fieldset className="space-y-2">
          <legend className="sr-only">المبلغ المدفوع</legend>
          <Option value="all" choice={choice} onChoose={setChoice} title={`استرجاع كامل المبلغ (${formatMoney(paid)})`} />
          <Option value="part" choice={choice} onChoose={setChoice} title="استرجاع جزء منه" hint="الباقي يُحتفظ به كرسوم إلغاء." />
          <Option value="none" choice={choice} onChoose={setChoice} title="عدم استرجاع شيء" hint="المبلغ كله يُحتفظ به كرسوم إلغاء." />
        </fieldset>
      )}

      {choice === "part" && (
        <TextField control={control} name="amount" label="المبلغ المُرجع للعميل" inputMode="decimal" dir="ltr" placeholder="0" autoComplete="off" />
      )}
      {(choice === "all" || choice === "part") && (
        <SelectField control={control} name="method" label="طريقة الاسترجاع" options={PAYMENT_METHOD_OPTIONS} />
      )}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          رجوع
        </Button>
        <Button type="submit" variant="destructive" disabled={choice === null || busy || formState.isSubmitting}>
          {busy && <Loader2 className="animate-spin" aria-hidden />}
          تأكيد الإلغاء
        </Button>
      </DialogFooter>
    </form>
  );
}

function Option({
  value,
  choice,
  onChoose,
  title,
  hint,
}: {
  value: Choice;
  choice: Choice | null;
  onChoose: (value: Choice) => void;
  title: string;
  hint?: string;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm has-focus-visible:ring-2 has-focus-visible:ring-ring/50",
        choice === value ? "border-primary bg-primary/5" : "hover:bg-muted",
      )}
    >
      <input type="radio" name="refund" value={value} checked={choice === value} onChange={() => onChoose(value)} className="mt-1 accent-primary" />
      <span>
        <span className="font-bold">{title}</span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
    </label>
  );
}
