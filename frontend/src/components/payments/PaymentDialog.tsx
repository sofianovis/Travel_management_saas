"use client";

import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { QueryKey } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { SelectField } from "@/components/form/SelectField";
import { TextField } from "@/components/form/TextField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api/client";
import { useApiAction } from "@/lib/api/queries";
import type { PaymentMethod } from "@/lib/api/types";
import { paymentSchema, type PaymentFormValues } from "@/lib/forms/payment";
import { formatMoney, subtractMoney } from "@/lib/format";
import { PAYMENT_METHOD_OPTIONS } from "@/lib/labels";

type Direction = "payment" | "refund";

/** What the dialog needs to know of a booking, whatever its kind. */
export interface PaymentTarget {
  id: string;
  reference: string;
  customerName: string;
  total: number;
  paid: number;
  /** The part of `paid` the bank has not cleared yet: it cannot be given back. */
  pending: number;
  /** Still to be paid; 0 when nothing more can be received. */
  due: number;
  /** Method of the last payment: the default for the next one. */
  method: PaymentMethod | null;
  /** Endpoint taking `{ direction, amount, method, note }`. */
  endpoint: string;
}

/** Records money received on a booking, or given back to the customer. */
export function PaymentDialog({ target, invalidate, onClose }: { target: PaymentTarget | null; invalidate: QueryKey[]; onClose: () => void }) {
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        {target && <Payment key={target.id} target={target} invalidate={invalidate} onDone={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

type FormProps = { target: PaymentTarget; invalidate: QueryKey[]; onDone: () => void };

function Payment({ target, invalidate, onDone }: FormProps) {
  const refundable = subtractMoney(target.paid, target.pending);
  const [direction, setDirection] = useState<Direction>(target.due > 0 ? "payment" : "refund");

  return (
    <>
      <DialogHeader>
        <DialogTitle>مدفوعات الحجز {target.reference}</DialogTitle>
        <DialogDescription>{target.customerName}</DialogDescription>
      </DialogHeader>

      <dl className="grid grid-cols-3 gap-2 rounded-xl bg-muted p-3 text-center text-sm">
        <Amount label="السعر" value={target.total} />
        <Amount label="المدفوع" value={target.paid} />
        <Amount label="المتبقي" value={target.due} strong />
      </dl>

      {target.pending > 0 && (
        <p className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-xs text-orange-800">
          من المدفوع {formatMoney(target.pending)} قيد التحصيل، ولا يمكن استرجاعه قبل تأكيد البنك.
        </p>
      )}

      <Tabs value={direction} onValueChange={(value) => setDirection(value as Direction)}>
        <TabsList className="w-full">
          <TabsTrigger value="payment" disabled={target.due <= 0}>
            استلام دفعة
          </TabsTrigger>
          <TabsTrigger value="refund" disabled={refundable <= 0}>
            استرجاع للعميل
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Keyed: each direction starts from its own amount and limit. */}
      <MoneyForm
        key={direction}
        target={target}
        direction={direction}
        max={direction === "payment" ? target.due : refundable}
        invalidate={invalidate}
        onDone={onDone}
      />
    </>
  );
}

function MoneyForm({ target, direction, max, invalidate, onDone }: FormProps & { direction: Direction; max: number }) {
  const run = useApiAction();
  const refund = direction === "refund";
  const { control, handleSubmit, setValue, formState } = useForm<PaymentFormValues>({
    resolver: zodResolver(
      paymentSchema(max, refund ? `أقصى مبلغ يمكن استرجاعه هو ${formatMoney(max)}` : `المبلغ يتجاوز المتبقي (${formatMoney(max)})`),
    ),
    defaultValues: { amount: "", method: target.method ?? "Cash", note: "" },
  });

  const method = useWatch({ control, name: "method" });

  const onSubmit = handleSubmit(async ({ amount, method, note }) => {
    const result = await run(() => api.post(target.endpoint, { direction, amount: Number(amount), method, note }), {
      success: refund ? "تم تسجيل الاسترجاع" : "تم تسجيل الدفعة",
      invalidate,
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
      <TextField control={control} name="note" label={method === "Cheque" ? "رقم الشيك والبنك" : "رقم العملية أو ملاحظة (اختياري)"} maxLength={200} autoComplete="off" />
      <p className="text-xs text-muted-foreground">
        {method === "Cheque" && !refund
          ? "يُخصم الشيك من المتبقي الآن، ويبقى قيد التحصيل في المالية حتى تؤكد أن البنك صرفه."
          : "تُسجل العملية بتاريخ اليوم في المالية وفي صندوقك المفتوح."}
      </p>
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
