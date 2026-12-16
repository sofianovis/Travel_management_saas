"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { SelectField } from "@/components/form/SelectField";
import { TextField } from "@/components/form/TextField";
import type { PaymentMethod } from "@/lib/api/types";
import { paymentSchema, type PaymentFormValues } from "@/lib/forms/payment";
import { formatMoney } from "@/lib/format";
import { PAYMENT_METHOD_OPTIONS } from "@/lib/labels";
import { cn } from "cn";

type Choice = "all" | "part" | "none";

/**
 * What happens to money already paid when a booking or a pilgrim is
 * cancelled: refund all, part or nothing. `max` is the most that can go
 * back; nothing is preselected while there is something to decide.
 */
export function useRefundChoice(max: number, lastMethod: PaymentMethod | null) {
  const [chosen, setChoice] = useState<Choice | null>(null);
  const choice: Choice | null = max > 0 ? chosen : "none";
  const { control, handleSubmit, getValues } = useForm<PaymentFormValues>({
    resolver: zodResolver(paymentSchema(max, `أقصى مبلغ يمكن استرجاعه هو ${formatMoney(max)}`)),
    defaultValues: { amount: "", method: lastMethod ?? "Cash", note: "" },
  });

  /** Calls `action` with the amount to refund, once a choice is made and the amount is valid. */
  const submit = (action: (refund: { refundAmount: number; method: string }) => Promise<void>) => {
    if (choice === "part") void handleSubmit(({ amount, method }) => action({ refundAmount: Number(amount), method }))();
    else if (choice) void action({ refundAmount: choice === "all" ? max : 0, method: choice === "all" ? getValues("method") : "" });
  };

  return { max, choice, setChoice, control, submit };
}

/** The choices above as form fields; renders nothing when there is nothing to refund. */
export function RefundChoice({ refund: { max, choice, setChoice, control } }: { refund: ReturnType<typeof useRefundChoice> }) {
  if (max <= 0) return null;
  return (
    <>
      <fieldset className="space-y-2">
        <legend className="sr-only">المبلغ المدفوع</legend>
        <Option value="all" choice={choice} onChoose={setChoice} title={`استرجاع كامل المبلغ (${formatMoney(max)})`} />
        <Option value="part" choice={choice} onChoose={setChoice} title="استرجاع جزء منه" hint="الباقي يُحتفظ به كرسوم إلغاء." />
        <Option value="none" choice={choice} onChoose={setChoice} title="عدم استرجاع شيء" hint="المبلغ كله يُحتفظ به كرسوم إلغاء." />
      </fieldset>
      {choice === "part" && (
        <TextField control={control} name="amount" label="المبلغ المُرجع للعميل" inputMode="decimal" dir="ltr" placeholder="0" autoComplete="off" />
      )}
      {(choice === "all" || choice === "part") && (
        <SelectField control={control} name="method" label="طريقة الاسترجاع" options={PAYMENT_METHOD_OPTIONS} />
      )}
    </>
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
