"use client";

import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "use-intl";
import { z } from "zod";
import { RadioOption } from "@/components/form/RadioOption";
import { SelectField } from "@/components/form/SelectField";
import { TextField } from "@/components/form/TextField";
import { CashNotice } from "@/components/payments/CashNotice";
import { useCan } from "@/components/shell/SessionContext";
import { Checkbox } from "@/components/ui/checkbox";
import { useTyped } from "@/components/ui/window-guard";
import type { AgreedTerms, CancellationStep, PaymentMethod } from "@/lib/api/types";
import { PAYMENT_METHODS } from "@/lib/api/values";
import { amountText } from "@/lib/forms/fields";
import { subtractMoney } from "@/lib/format";
import { tr } from "@/lib/i18n/browser";
import { useMoney } from "@/lib/i18n/use-money";
import { useOptions } from "@/lib/i18n/use-options";
import { useTermsText } from "@/lib/i18n/use-terms-text";
import { mostKept, settleFee, type Withdrawal } from "@/lib/umrah/terms";

/** What the terms say about those who leave today. */
export interface AppliedTerms {
  step: CancellationStep | null;
  base: AgreedTerms["base"];
  /** Kept from all those who leave. */
  fee: number;
}

/** The part of the request that settles the money (backend: WithdrawPilgrimsDto). */
export interface Settlement {
  refundAmount: number;
  addedFee: number;
  /** Owed to the customer, given back later from the payment window. */
  refundLater: number;
  method: string;
}

const keptSchema = (max: number, tooMuch: string) =>
  z.object({
    amount: amountText(() => tr("umrahTerms.withdraw.keptField")).refine((value) => !(Number(value) > max), { error: () => tooMuch }),
    method: z.enum(PAYMENT_METHODS),
  });
type KeptValues = z.input<ReturnType<typeof keptSchema>>;

/**
 * What the agency keeps when pilgrims withdraw: the terms' amount unless
 * someone who may refund decides on another one. Without that right the
 * withdrawal is recorded with nothing given back; the booking says what a
 * manager still has to give back.
 */
export function useWithdrawalTerms(withdrawal: Withdrawal, applied: AppliedTerms, lastMethod: PaymentMethod | null) {
  const t = useTranslations("umrahTerms.withdraw");
  const money = useMoney();
  const mayRefund = useCan()("money.refund");
  const [choice, setChoice] = useState<"terms" | "other">("terms");
  // The customer is not there, or the amount is over what this person may refund in a day.
  const [payLater, setPayLater] = useState(false);
  const max = mostKept(withdrawal);
  const { control, handleSubmit, getValues, formState } = useForm<KeptValues>({
    resolver: zodResolver(keptSchema(max, t("tooMuch", { amount: money(max) }))),
    defaultValues: { amount: "", method: lastMethod ?? "Cash" },
  });
  useTyped(formState.isDirty);
  const typed = Number(useWatch({ control, name: "amount" }));
  const other = choice === "other";
  const settled = settleFee(withdrawal, other ? Math.min(typed > 0 ? typed : 0, max) : applied.fee);

  const send = (fee: number, method: PaymentMethod, action: (settlement: Settlement) => Promise<void>) => {
    const { refund, refundNow, added } = settleFee(withdrawal, fee);
    const refundAmount = mayRefund && !payLater ? refundNow : 0;
    return action({ refundAmount, addedFee: added, refundLater: subtractMoney(refund, refundAmount), method: refundAmount > 0 ? method : "" });
  };
  /** Calls `action` with the settlement, once the typed amount is valid. */
  const submit = (action: (settlement: Settlement) => Promise<void>) => {
    if (other) void handleSubmit(({ amount, method }) => send(Number(amount), method, action))();
    else void send(applied.fee, getValues("method"), action);
  };

  return { applied, choice, setChoice, payLater, setPayLater, control, settled, mayRefund, submit };
}

/** The choice above as form fields, with what it changes for the customer. */
export function WithdrawalTerms({
  terms: { applied, choice, setChoice, payLater, setPayLater, control, settled, mayRefund },
}: {
  terms: ReturnType<typeof useWithdrawalTerms>;
}) {
  const t = useTranslations("umrahTerms.withdraw");
  const bookings = useTranslations("umrah.bookings");
  const payments = useTranslations("payments");
  const money = useMoney();
  const options = useOptions();
  const text = useTermsText();
  const { step, base, fee } = applied;
  const button = bookings("pay");
  const rule = step ? `${text.when(step)} · ${text.keeps(step, base)}` : t("before");
  const later = subtractMoney(settled.refund, settled.refundNow);
  const method = useWatch({ control, name: "method" });

  return (
    <div className="space-y-4">
      {mayRefund ? (
        <fieldset className="space-y-2">
          <legend className="sr-only">{t("label")}</legend>
          <RadioOption group="kept" value="terms" choice={choice} onChoose={setChoice} title={t("asTerms")} hint={rule} />
          <RadioOption group="kept" value="other" choice={choice} onChoose={setChoice} title={t("other")} hint={t("otherHint")} />
        </fieldset>
      ) : (
        <p className="text-sm">
          <span className="font-bold">{t("asTerms")}</span>
          <span className="block text-xs text-muted-foreground">{rule}</span>
        </p>
      )}
      {choice === "other" && <TextField control={control} name="amount" required label={t("keptField")} amount="words" />}

      <dl className="space-y-1 rounded-lg bg-muted p-3 text-sm" aria-live="polite">
        <Line label={t("kept")} value={money(settled.kept)} />
        {settled.added > 0 ? (
          <Line label={t("added")} value={money(settled.added)} strong />
        ) : (
          <Line label={t("refund")} value={money(settled.refund)} strong />
        )}
      </dl>
      {choice === "terms" && settled.kept < fee && <p className="text-xs text-muted-foreground">{t("capped", { amount: money(fee) })}</p>}
      {settled.refund > 0 &&
        (mayRefund ? (
          later > 0 && <p className="text-xs text-orange-700">{t("pending", { amount: money(later), button })}</p>
        ) : (
          <p className="text-xs text-orange-700">{t("noRight", { amount: money(settled.refund), button })}</p>
        ))}
      {mayRefund && settled.refundNow > 0 && (
        <>
          <label className="flex cursor-pointer items-start gap-2 text-sm">
            <Checkbox className="mt-0.5" checked={payLater} onCheckedChange={(checked) => setPayLater(checked === true)} />
            <span>
              {t("payLater")}
              <span className="block text-xs text-muted-foreground">{t("payLaterHint", { button })}</span>
            </span>
          </label>
          {!payLater && (
            <>
              <SelectField control={control} name="method" label={payments("refundMethod")} options={options("paymentMethod", PAYMENT_METHODS)} />
              {method === "Cash" && <CashNotice />}
            </>
          )}
        </>
      )}
    </div>
  );
}

function Line({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={strong ? "font-bold" : undefined}>{value}</dd>
    </div>
  );
}
