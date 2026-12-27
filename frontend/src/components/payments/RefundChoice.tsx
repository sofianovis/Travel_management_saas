"use client";

import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "use-intl";
import { RadioOption } from "@/components/form/RadioOption";
import { SelectField } from "@/components/form/SelectField";
import { useCan } from "@/components/shell/SessionContext";
import { TextField } from "@/components/form/TextField";
import { useTyped } from "@/components/ui/window-guard";
import type { PaymentMethod } from "@/lib/api/types";
import { PAYMENT_METHODS } from "@/lib/api/values";
import { paymentSchema, type PaymentFormValues } from "@/lib/forms/payment";
import { subtractMoney } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { useOptions } from "@/lib/i18n/use-options";
import { CashNotice } from "./CashNotice";

type Choice = "all" | "part" | "later" | "none";

export interface RefundLimits {
  /** Can be given back now: what the bank has cleared. */
  now: number;
  /** Can go back to the customer at all, now or later: cheques included. */
  whole: number;
}

/** The part of the request about the money. `refundLater`: written on the booking until someone who may refund gives it back. */
export interface RefundBody {
  refundAmount: number;
  refundLater: number;
  method: string;
}

/**
 * What happens to money already paid when a booking or a pilgrim is
 * cancelled: given back now (all or part), promised for later, or kept.
 * Nothing is preselected while there is something to decide.
 */
export function useRefundChoice({ now, whole }: RefundLimits, lastMethod: PaymentMethod | null) {
  const t = useTranslations("payments");
  const money = useMoney();
  const [chosen, setChosen] = useState<Choice | null>(null);
  const choice: Choice | null = whole > 0 ? chosen : "none";
  const max = choice === "later" ? whole : now;
  const { control, handleSubmit, getValues, setValue, clearErrors, formState } = useForm<PaymentFormValues>({
    resolver: zodResolver(paymentSchema(max, t(choice === "later" ? "choice.laterTooMuch" : "refundTooMuch", { amount: money(max) }))),
    defaultValues: { amount: "", method: lastMethod ?? "Cash", note: "", alreadyCounted: false },
  });
  useTyped(formState.isDirty);

  const setChoice = (next: Choice) => {
    setChosen(next);
    // Everything is promised, unless told otherwise.
    setValue("amount", next === "later" ? String(whole) : "", { shouldDirty: true });
    clearErrors();
  };

  /** Calls `action` with what goes back, once a choice is made and the amount is valid. */
  const submit = (action: (refund: RefundBody) => Promise<void>) => {
    if (choice === "all") void action({ refundAmount: now, refundLater: subtractMoney(whole, now), method: getValues("method") });
    else if (choice === "none") void action({ refundAmount: 0, refundLater: 0, method: "" });
    else if (choice === "part") void handleSubmit(({ amount, method }) => action({ refundAmount: Number(amount), refundLater: 0, method }))();
    else if (choice === "later") void handleSubmit(({ amount }) => action({ refundAmount: 0, refundLater: Number(amount), method: "" }))();
  };

  return { now, whole, choice, setChoice, control, submit };
}

/** The choices above as form fields; renders nothing when there is nothing to give back. */
export function RefundChoice({ refund: { now, whole, choice, setChoice, control } }: { refund: ReturnType<typeof useRefundChoice> }) {
  const t = useTranslations("payments");
  const money = useMoney();
  const options = useOptions();
  // Without the right, money is promised or kept: the API would refuse the rest.
  const mayRefund = useCan()("money.refund");
  const method = useWatch({ control, name: "method" });
  if (whole <= 0) return null;
  const uncleared = subtractMoney(whole, now);
  const option = { group: "refund", choice, onChoose: setChoice };
  return (
    <>
      <fieldset className="space-y-2">
        <legend className="sr-only">{t("choice.label")}</legend>
        {!mayRefund && <p className="text-xs text-muted-foreground">{t("choice.noRight")}</p>}
        {now > 0 && (
          <>
            <RadioOption
              {...option}
              value="all"
              title={t("choice.all", { amount: money(now) })}
              hint={uncleared > 0 ? t("choice.allRest", { amount: money(uncleared) }) : undefined}
              disabled={!mayRefund}
            />
            <RadioOption {...option} value="part" title={t("choice.part")} hint={t("choice.partHint")} disabled={!mayRefund} />
          </>
        )}
        <RadioOption {...option} value="later" title={t("choice.later")} hint={t("choice.laterHint")} />
        <RadioOption {...option} value="none" title={t("choice.none")} hint={t("choice.noneHint")} />
      </fieldset>
      {(choice === "part" || choice === "later") && (
        <TextField
          key={choice}
          control={control}
          name="amount"
          required
          label={t(choice === "part" ? "choice.amount" : "choice.laterAmount")}
          description={choice === "later" ? t("choice.partHint") : undefined}
          amount="words"
        />
      )}
      {(choice === "all" || choice === "part") && (
        <>
          <SelectField control={control} name="method" label={t("refundMethod")} options={options("paymentMethod", PAYMENT_METHODS)} />
          {method === "Cash" && <CashNotice />}
        </>
      )}
    </>
  );
}
