"use client";

import { useEffect, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { QueryKey } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useTranslations } from "use-intl";
import { focusFirstField } from "@/components/form/Latest";
import { SelectField } from "@/components/form/SelectField";
import { TextField } from "@/components/form/TextField";
import { useCan } from "@/components/shell/SessionContext";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogCancel, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { ChoiceButtons } from "@/components/data/ChoiceButtons";
import { useTyped } from "@/components/ui/window-guard";
import { useApiAction, useBookingPayments } from "@/lib/api/queries";
import type { BookingPayments, PaymentMethod, Receipt, WithReceipt } from "@/lib/api/types";
import { PAYMENT_METHODS } from "@/lib/api/values";
import { paymentSchema, type PaymentFormValues } from "@/lib/forms/payment";
import { isolatedDay, subtractMoney } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { useOptions } from "@/lib/i18n/use-options";
import { CashNotice, useTill } from "./CashNotice";
import { PaymentLines } from "./PaymentLines";
import { PaymentSaved } from "./PaymentSaved";

type Direction = "payment" | "refund";

/** The balance as the list behind shows it: used only when it cannot be read again. */
type ShownBalance = Pick<BookingPayments, "total" | "paidAmount" | "pendingAmount" | "remaining"> & Partial<Pick<BookingPayments, "refundDue">>;

/** What the dialog needs to know of a booking, whatever its kind. */
export interface PaymentTarget {
  id: string;
  reference: string;
  customerName: string;
  /** For the WhatsApp message with the receipt. */
  phone: string | null;
  shown: ShownBalance;
  /** What to ask for now, when the booking has payment dates: all that is late, or the next payment. */
  asked?: { amount: number; dueOn: string; late: boolean } | null;
  /** Method of the last payment: the default for the next one. */
  method: PaymentMethod | null;
  /** Endpoint taking `{ direction, amount, method, note, alreadyCounted }`. */
  endpoint: string;
}

/**
 * Records money received on a booking, or given back to the customer, then
 * offers the receipt. Earlier payments are listed with theirs; one typed by
 * mistake is cancelled there too.
 */
export function PaymentDialog({ target, invalidate, onClose }: { target: PaymentTarget | null; invalidate: QueryKey[]; onClose: () => void }) {
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-md">
        {target && <Payment key={target.id} target={target} invalidate={invalidate} onDone={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

type PaymentProps = { target: PaymentTarget; invalidate: QueryKey[]; onDone: () => void };
type FormProps = PaymentProps & { onSaved: (receipt: Receipt) => void };

function Payment(props: PaymentProps) {
  const [saved, setSaved] = useState<Receipt | null>(null);
  const { customerName, phone } = props.target;
  if (saved) return <PaymentSaved receipt={saved} customerName={customerName} phone={phone} onClose={props.onDone} />;
  return <PaymentForm {...props} onSaved={setSaved} />;
}

function PaymentForm(props: FormProps) {
  const t = useTranslations("payments");
  const common = useTranslations("common");
  const { target } = props;
  const { data, isError, isFetching, refetch } = useBookingPayments(target.id);
  const ready = data !== undefined || isError;
  useEffect(() => {
    if (ready) focusFirstField();
  }, [ready]);

  return (
    <>
      <DialogHeader>
        <DialogTitle className="pe-8">{t("title", { reference: target.reference })}</DialogTitle>
        <DialogDescription>{target.customerName}</DialogDescription>
      </DialogHeader>
      {ready ? <Balance {...props} payments={data ?? null} /> : <Skeleton className="h-56 w-full" />}
      {isError && !data && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-xs text-red-700">
          {t("entries.loadFailed")}
          <Button type="button" size="sm" variant="outline" disabled={isFetching} onClick={() => void refetch()}>
            {common("saving.again")}
          </Button>
        </div>
      )}
    </>
  );
}

function Balance({ payments, ...props }: FormProps & { /** Null when they could not be read. */ payments: BookingPayments | null }) {
  const t = useTranslations("payments");
  const common = useTranslations("common");
  const money = useMoney();
  const { target, onDone } = props;
  const mayRefund = useCan()("money.refund");
  const { total, paidAmount, pendingAmount, remaining, refundDue = 0 } = payments ?? target.shown;
  const refundable = subtractMoney(paidAmount, pendingAmount);
  // What can be given back now of the money owed to the customer.
  const owed = Math.min(refundDue, refundable);
  const open: Record<Direction, boolean> = { payment: remaining > 0, refund: refundable > 0 && mayRefund };

  const [chosen, setChosen] = useState<Direction>(open.refund && (owed > 0 || !open.payment) ? "refund" : "payment");
  // Cancelling a payment changes what is possible: the other direction is shown when this one closed.
  const direction = open[chosen] ? chosen : chosen === "payment" ? "refund" : "payment";
  // The dates were agreed on what the list shows.
  const asked = remaining === target.shown.remaining ? target.asked : null;

  return (
    <>
      <dl className="grid grid-cols-3 gap-2 rounded-xl bg-muted p-3 text-center text-sm">
        <Amount label={t("price")} value={total} />
        <Amount label={t("paid")} value={paidAmount} />
        <Amount label={t("due")} value={remaining} />
      </dl>

      {pendingAmount > 0 && <Note>{t("pending", { amount: money(pendingAmount) })}</Note>}
      {refundDue > 0 && <Note>{t("owed", { amount: money(refundDue) })}</Note>}

      {payments && <PaymentLines payments={payments} />}

      {!mayRefund && refundable > 0 && <p className="text-xs text-muted-foreground">{t("noRefundRight")}</p>}
      {open[direction] ? (
        <>
          <ChoiceButtons<Direction>
            label={t("kind")}
            className="w-full"
            options={[
              { value: "payment", label: t("receive"), disabled: !open.payment },
              { value: "refund", label: t("refund"), disabled: !open.refund },
            ]}
            value={direction}
            onChange={setChosen}
          />
          {/* Keyed: each direction starts from its own amount and limit. */}
          <MoneyForm
            {...props}
            key={direction}
            asked={asked}
            direction={direction}
            max={direction === "payment" ? remaining : refundable}
            proposed={direction === "refund" ? owed : 0}
          />
        </>
      ) : (
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onDone}>
            {common("close")}
          </Button>
        </DialogFooter>
      )}
    </>
  );
}

function MoneyForm({
  target,
  asked,
  direction,
  max,
  proposed,
  invalidate,
  onDone,
  onSaved,
}: FormProps & {
  asked: PaymentTarget["asked"];
  direction: Direction;
  max: number;
  /** The amount to start with; 0 leaves the field empty. */
  proposed: number;
}) {
  const t = useTranslations();
  const money = useMoney();
  const options = useOptions();
  const run = useApiAction();
  const can = useCan();
  const till = useTill();
  const refund = direction === "refund";
  const { control, handleSubmit, setValue, formState } = useForm<PaymentFormValues>({
    resolver: zodResolver(
      paymentSchema(max, refund ? t("payments.refundTooMuch", { amount: money(max) }) : t("payments.tooMuch", { amount: money(max) })),
    ),
    defaultValues: { amount: proposed > 0 ? String(proposed) : "", method: target.method ?? "Cash", note: "", alreadyCounted: false },
  });
  useTyped(formState.isDirty, formState.isSubmitting);

  const [method, ticked] = useWatch({ control, name: ["method", "alreadyCounted"] });
  const cash = method === "Cash";
  // Recording again, correctly, cash that a closed till has counted: only those who cancel payments do that.
  const mayCorrect = !refund && cash && till.state !== null && till.state !== "unused" && can("payment.cancel");
  const alreadyCounted = mayCorrect && ticked;
  const fill = (amount: number) => setValue("amount", String(amount), { shouldDirty: true, shouldValidate: true });

  const onSubmit = handleSubmit(async ({ amount, method, note }) => {
    const body = { direction, amount: Number(amount), method, note, ...(alreadyCounted && { alreadyCounted }) };
    const result = await run((save) => save.post<WithReceipt>(target.endpoint, body), { invalidate });
    // The window then says it was saved, with the receipt.
    if (result.ok && result.data.receipt) onSaved(result.data.receipt);
    else if (result.over) onDone();
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <TextField
        control={control}
        name="amount"
        required
        label={refund ? t("payments.refundAmount") : t("payments.receivedAmount")}
        amount="words"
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
          {t(asked.late ? "payments.late" : "payments.next", { amount: money(asked.amount), date: isolatedDay(asked.dueOn) })}
        </Button>
      )}
      <SelectField
        control={control}
        name="method"
        label={refund ? t("payments.refundMethod") : t("payments.method")}
        options={options("paymentMethod", PAYMENT_METHODS)}
      />
      {cash && !alreadyCounted && <CashNotice />}
      {mayCorrect && (
        <Controller
          control={control}
          name="alreadyCounted"
          render={({ field }) => (
            <label className="flex cursor-pointer items-start gap-2 text-sm">
              <Checkbox className="mt-0.5" checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
              <span>
                {t("payments.till.counted")}
                <span className="block text-xs text-muted-foreground">{t("payments.till.countedHint")}</span>
              </span>
            </label>
          )}
        />
      )}
      <TextField
        control={control}
        name="note"
        label={method === "Cheque" ? t("payments.chequeNote") : t("payments.note")}
        maxLength={200}
        autoComplete="off"
      />
      <p className="text-xs text-muted-foreground">
        {method === "Cheque" && !refund
          ? t("payments.chequeHelp")
          : t(cash && !alreadyCounted && till.state === "open" ? "payments.helpTill" : "payments.help")}
      </p>
      <DialogFooter>
        <DialogCancel />
        <Button type="submit" variant={refund ? "destructive" : "default"} disabled={formState.isSubmitting}>
          {formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden />}
          {refund ? t("payments.submitRefund") : t("payments.submit")}
        </Button>
      </DialogFooter>
    </form>
  );
}

function Note({ children }: { children: string }) {
  return <p className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-xs text-orange-800">{children}</p>;
}

function Amount({ label, value }: { label: string; value: number }) {
  const money = useMoney();
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-bold">{money(value)}</dd>
    </div>
  );
}
