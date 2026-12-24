"use client";

import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { QueryKey } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useTranslations } from "use-intl";
import { SelectField } from "@/components/form/SelectField";
import { TextField } from "@/components/form/TextField";
import { useCan } from "@/components/shell/SessionContext";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ChoiceButtons } from "@/components/data/ChoiceButtons";
import { api } from "@/lib/api/client";
import { useApiAction } from "@/lib/api/queries";
import type { PaymentMethod } from "@/lib/api/types";
import { PAYMENT_METHODS } from "@/lib/api/values";
import { paymentSchema, type PaymentFormValues } from "@/lib/forms/payment";
import { isolated, subtractMoney } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { useOptions } from "@/lib/i18n/use-options";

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
  /** What to ask for now, when the booking has payment dates: all that is late, or the next payment. */
  asked?: { amount: number; dueOn: string; late: boolean } | null;
  /** Owed to the customer after a withdrawal; proposed when giving money back. */
  owed?: number;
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
  const t = useTranslations("payments");
  const money = useMoney();
  const refundable = subtractMoney(target.paid, target.pending);
  const mayRefund = useCan()("money.refund");
  // What can be given back now of the money owed to the customer.
  const owed = Math.min(target.owed ?? 0, refundable);
  const [direction, setDirection] = useState<Direction>(mayRefund && (owed > 0 || target.due <= 0) ? "refund" : "payment");

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("title", { reference: target.reference })}</DialogTitle>
        <DialogDescription>{target.customerName}</DialogDescription>
      </DialogHeader>

      <dl className="grid grid-cols-3 gap-2 rounded-xl bg-muted p-3 text-center text-sm">
        <Amount label={t("price")} value={target.total} />
        <Amount label={t("paid")} value={target.paid} />
        <Amount label={t("due")} value={target.due} strong />
      </dl>

      {target.pending > 0 && (
        <p className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-xs text-orange-800">
          {t("pending", { amount: money(target.pending) })}
        </p>
      )}

      {(target.owed ?? 0) > 0 && (
        <p className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-xs text-orange-800">
          {t("owed", { amount: money(target.owed ?? 0) })}
        </p>
      )}

      <ChoiceButtons<Direction>
        label={t("kind")}
        className="w-full"
        options={[
          { value: "payment", label: t("receive"), disabled: target.due <= 0 },
          { value: "refund", label: t("refund"), disabled: refundable <= 0 || !mayRefund },
        ]}
        value={direction}
        onChange={setDirection}
      />
      {!mayRefund && refundable > 0 && <p className="text-xs text-muted-foreground">{t("noRefundRight")}</p>}

      {/* Keyed: each direction starts from its own amount and limit. */}
      <MoneyForm
        key={direction}
        target={target}
        direction={direction}
        max={direction === "payment" ? target.due : refundable}
        proposed={direction === "refund" ? owed : 0}
        invalidate={invalidate}
        onDone={onDone}
      />
    </>
  );
}

function MoneyForm({
  target,
  direction,
  max,
  proposed,
  invalidate,
  onDone,
}: FormProps & {
  direction: Direction;
  max: number;
  /** The amount to start with; 0 leaves the field empty. */
  proposed: number;
}) {
  const t = useTranslations();
  const money = useMoney();
  const options = useOptions();
  const run = useApiAction();
  const refund = direction === "refund";
  const { control, handleSubmit, setValue, formState } = useForm<PaymentFormValues>({
    resolver: zodResolver(
      paymentSchema(max, refund ? t("payments.refundTooMuch", { amount: money(max) }) : t("payments.tooMuch", { amount: money(max) })),
    ),
    defaultValues: { amount: proposed > 0 ? String(proposed) : "", method: target.method ?? "Cash", note: "" },
  });

  const method = useWatch({ control, name: "method" });
  const { asked } = target;
  const fill = (amount: number) => setValue("amount", String(amount), { shouldDirty: true, shouldValidate: true });

  const onSubmit = handleSubmit(async ({ amount, method, note }) => {
    const result = await run(() => api.post(target.endpoint, { direction, amount: Number(amount), method, note }), {
      success: refund ? t("payments.refundSaved") : t("payments.saved"),
      invalidate,
    });
    if (result.ok) onDone();
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <TextField
        control={control}
        name="amount"
        label={refund ? t("payments.refundAmount") : t("payments.receivedAmount")}
        inputMode="decimal"
        dir="ltr"
        placeholder="0"
        autoComplete="off"
        data-autofocus
        addon={
          <Button type="button" variant="outline" className="h-10" onClick={() => fill(max)}>
            {refund ? t("payments.allPaid") : t("payments.allDue")}
          </Button>
        }
      />
      {/* The whole rest has its own button. */}
      {!refund && asked && asked.amount < max && (
        <Button type="button" variant="outline" size="sm" onClick={() => fill(asked.amount)}>
          {t(asked.late ? "payments.late" : "payments.next", { amount: money(asked.amount), date: isolated(asked.dueOn) })}
        </Button>
      )}
      <SelectField
        control={control}
        name="method"
        label={refund ? t("payments.refundMethod") : t("payments.method")}
        options={options("paymentMethod", PAYMENT_METHODS)}
      />
      <TextField
        control={control}
        name="note"
        label={method === "Cheque" ? t("payments.chequeNote") : t("payments.note")}
        maxLength={200}
        autoComplete="off"
      />
      <p className="text-xs text-muted-foreground">{method === "Cheque" && !refund ? t("payments.chequeHelp") : t("payments.help")}</p>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" variant={refund ? "destructive" : "default"} disabled={formState.isSubmitting}>
          {formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden />}
          {refund ? t("payments.submitRefund") : t("payments.submit")}
        </Button>
      </DialogFooter>
    </form>
  );
}

function Amount({ label, value, strong = false }: { label: string; value: number; strong?: boolean }) {
  const money = useMoney();
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={strong && value > 0 ? "font-bold text-red-600" : "font-bold"}>{money(value)}</dd>
    </div>
  );
}
