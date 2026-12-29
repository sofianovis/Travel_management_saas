"use client";

import { useId, useState } from "react";
import { CheckCircle2, MessageCircle, Printer } from "lucide-react";
import { useTranslations } from "use-intl";
import { SignedAmount } from "@/components/finance/finance-utils";
import { VoucherPrint } from "@/components/finance/VoucherPrint";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useBookingDebt, useBookingPayments } from "@/lib/api/queries";
import type { Debt, Receipt } from "@/lib/api/types";
import { dayFirst, isolated, whatsappUrl } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { DueLines } from "./DueLines";
import { useDueMessage } from "./use-due-message";

/**
 * What a payment window shows once the money is recorded: "Saved", the
 * receipt to print or to send on WhatsApp, and what is left to pay
 * (interface audit, piece 3, step B).
 */
export function PaymentSaved({
  receipt,
  customerName,
  phone,
  booked = false,
  onClose,
}: {
  receipt: Receipt;
  customerName: string;
  /** Null: the customer has no number, which is said. Undefined: nobody to write to. */
  phone?: string | null;
  /** The booking itself was just made, with this payment. */
  booked?: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("payments");
  const common = useTranslations("common");
  const labels = useTranslations("labels");
  const money = useMoney();
  const [printing, setPrinting] = useState(false);
  const received = receipt.type === "income";
  const bookingId = receipt.bookingId ?? receipt.umrahBookingId;
  // Null once all is paid; undefined until it is known, or when it cannot be read.
  const { data: debt, isError } = useBookingDebt(bookingId);
  // An earlier cheque may still wait at the bank: "all is paid" is then not true yet.
  const payments = useBookingPayments(bookingId);
  const known = bookingId === null || ((debt !== undefined || isError) && (payments.data !== undefined || payments.isError));
  const waiting = payments.data?.pendingAmount;
  const message = useReceiptMessage()(receipt, customerName, debt, waiting);
  const url = known ? whatsappUrl(phone ?? null, message) : null;
  const reference = isolated(receipt.ref ?? "");
  // Read with the button that takes the focus: a changed title alone is not announced.
  const savedId = useId();

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2 pe-8">
          <CheckCircle2 aria-hidden className="size-5 shrink-0 text-green-600" />
          <span id={savedId}>{booked ? t("done.booked", { reference }) : t(received ? "saved" : "refundSaved")}</span>
        </DialogTitle>
        <DialogDescription>{customerName || labels(`transactionCategory.${receipt.category}`)}</DialogDescription>
      </DialogHeader>

      <div role="status" className="space-y-1 rounded-xl bg-muted p-4 text-center text-sm">
        <p className="text-xl">
          <SignedAmount type={receipt.type} status={receipt.status} amount={receipt.amount} />
        </p>
        <p className="text-gray-600">
          {labels(`paymentMethod.${receipt.method}`)} · <bdi className="font-mono">{receipt.reference}</bdi>
        </p>
        {receipt.status === "pending" ? (
          <p className="text-xs text-orange-700">{t("done.pending")}</p>
        ) : (
          !!waiting && <p className="text-xs text-orange-700">{t("done.waiting", { amount: money(waiting) })}</p>
        )}
        {!known && <Skeleton className="mx-auto h-5 w-48" />}
        {debt && (
          <div className="pt-1">
            <p className="font-bold text-gray-900">{t("done.left", { reference, amount: money(debt.remaining) })}</p>
            <DueLines late={debt.late} next={debt.next} remaining={debt.remaining} className="mx-auto max-w-none" />
          </div>
        )}
        {debt === null && received && <p className="pt-1 text-green-700">{t("done.nothingLeft", { reference })}</p>}
      </div>

      {phone !== undefined && known && url === null && <p className="text-xs text-muted-foreground">{t("done.noPhone")}</p>}
      <DialogFooter className="sm:flex-wrap">
        <Button type="button" variant="outline" onClick={onClose}>
          {common("close")}
        </Button>
        {phone !== undefined &&
          (url ? (
            <Button asChild variant="outline" className="hover:bg-green-50 hover:text-green-700">
              <a href={url} target="_blank" rel="noreferrer">
                <MessageCircle aria-hidden /> {t("done.whatsapp")}
              </a>
            </Button>
          ) : (
            <Button type="button" variant="outline" disabled>
              <MessageCircle aria-hidden /> {t("done.whatsapp")}
            </Button>
          ))}
        <Button type="button" autoFocus aria-describedby={savedId} onClick={() => setPrinting(true)}>
          <Printer aria-hidden /> {t(received ? "done.printReceipt" : "done.printVoucher")}
        </Button>
      </DialogFooter>
      {printing && <VoucherPrint entry={receipt} onDone={() => setPrinting(false)} />}
    </>
  );
}

/** Writes the WhatsApp message that goes with a receipt, in the language of the page. `debt` or `waiting` (at the bank) undefined: not known, and not said. */
function useReceiptMessage() {
  const t = useTranslations("payments.done.message");
  const labels = useTranslations("labels");
  const money = useMoney();
  const dueLines = useDueMessage();
  return (receipt: Receipt, name: string, debt: Debt | null | undefined, waiting: number | undefined) => {
    const received = receipt.type === "income";
    const pending = receipt.status === "pending";
    const onBooking = receipt.bookingId !== null || receipt.umrahBookingId !== null;
    return [
      t("hello", { name }),
      t(received ? "received" : "gaveBack", {
        amount: money(receipt.amount),
        method: labels(`paymentMethod.${receipt.method}`),
        date: dayFirst(receipt.date),
      }),
      onBooking && receipt.ref && t("booking", { reference: receipt.ref }),
      t(received ? "receipt" : "voucher", { reference: receipt.reference }),
      pending && t("pending"),
      !pending && !!waiting && t("waiting", { amount: money(waiting) }),
      debt && t("left", { amount: money(debt.remaining) }),
      ...(debt ? dueLines(debt) : []),
      // Not before the bank has paid every cheque.
      debt === null && received && !pending && waiting === 0 && t("nothingLeft"),
      t("bye"),
    ]
      .filter((line) => typeof line === "string")
      .join("\n");
  };
}
