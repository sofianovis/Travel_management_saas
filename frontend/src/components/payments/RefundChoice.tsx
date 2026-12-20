"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "use-intl";
import { SelectField } from "@/components/form/SelectField";
import { useCan } from "@/components/shell/SessionContext";
import { TextField } from "@/components/form/TextField";
import type { PaymentMethod } from "@/lib/api/types";
import { PAYMENT_METHODS } from "@/lib/api/values";
import { paymentSchema, type PaymentFormValues } from "@/lib/forms/payment";
import { useMoney } from "@/lib/i18n/use-money";
import { useOptions } from "@/lib/i18n/use-options";
import { cn } from "cn";

type Choice = "all" | "part" | "none";

/**
 * What happens to money already paid when a booking or a pilgrim is
 * cancelled: refund all, part or nothing. `max` is the most that can go
 * back; nothing is preselected while there is something to decide.
 */
export function useRefundChoice(max: number, lastMethod: PaymentMethod | null) {
  const t = useTranslations("payments");
  const money = useMoney();
  const [chosen, setChoice] = useState<Choice | null>(null);
  const choice: Choice | null = max > 0 ? chosen : "none";
  const { control, handleSubmit, getValues } = useForm<PaymentFormValues>({
    resolver: zodResolver(paymentSchema(max, t("refundTooMuch", { amount: money(max) }))),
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
  const t = useTranslations("payments");
  const money = useMoney();
  const options = useOptions();
  // Without the right, only "nothing" is open: the API would refuse the rest.
  const mayRefund = useCan()("money.refund");
  if (max <= 0) return null;
  return (
    <>
      <fieldset className="space-y-2">
        <legend className="sr-only">{t("choice.label")}</legend>
        {!mayRefund && <p className="text-xs text-muted-foreground">{t("noRefundRight")}</p>}
        <Option value="all" choice={choice} onChoose={setChoice} title={t("choice.all", { amount: money(max) })} disabled={!mayRefund} />
        <Option value="part" choice={choice} onChoose={setChoice} title={t("choice.part")} hint={t("choice.partHint")} disabled={!mayRefund} />
        <Option value="none" choice={choice} onChoose={setChoice} title={t("choice.none")} hint={t("choice.noneHint")} />
      </fieldset>
      {choice === "part" && (
        <TextField control={control} name="amount" label={t("choice.amount")} inputMode="decimal" dir="ltr" placeholder="0" autoComplete="off" />
      )}
      {(choice === "all" || choice === "part") && (
        <SelectField control={control} name="method" label={t("refundMethod")} options={options("paymentMethod", PAYMENT_METHODS)} />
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
  disabled = false,
}: {
  value: Choice;
  choice: Choice | null;
  onChoose: (value: Choice) => void;
  title: string;
  hint?: string;
  disabled?: boolean;
}) {
  return (
    <label
      className={cn(
        "flex items-start gap-3 rounded-lg border p-3 text-sm has-focus-visible:ring-2 has-focus-visible:ring-ring/50",
        disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
        choice === value ? "border-primary bg-primary/5" : !disabled && "hover:bg-muted",
      )}
    >
      <input
        type="radio"
        name="refund"
        value={value}
        checked={choice === value}
        disabled={disabled}
        onChange={() => onChoose(value)}
        className="mt-1 accent-primary"
      />
      <span>
        <span className="font-bold">{title}</span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
    </label>
  );
}
