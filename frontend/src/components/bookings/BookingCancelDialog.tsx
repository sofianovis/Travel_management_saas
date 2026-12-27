"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useTranslations } from "use-intl";
import { z } from "zod";
import { TextField } from "@/components/form/TextField";
import { RefundChoice, useRefundChoice, type RefundBody } from "@/components/payments/RefundChoice";
import { useCan } from "@/components/shell/SessionContext";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useApiAction } from "@/lib/api/queries";
import type { Booking } from "@/lib/api/types";
import { amountText } from "@/lib/forms/fields";
import { subtractMoney } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { BOOKING_KEYS } from "./booking-utils";

/**
 * Cancels a booking. When money was paid, staff must say what happens to it:
 * refund all, part or nothing (nothing is preselected on purpose). Those who
 * see costs also say what the supplier kept: the cancelled booking's cost in
 * the profit report (phase 1, piece 4).
 */
export function BookingCancelDialog({ booking, onClose }: { booking: Booking | null; onClose: () => void }) {
  return (
    <Dialog open={booking !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-md">
        {booking && <Cancel key={booking.id} booking={booking} onDone={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function Cancel({ booking, onDone }: { booking: Booking; onDone: () => void }) {
  const t = useTranslations("bookings.cancel");
  const common = useTranslations("common");
  const money = useMoney();
  const run = useApiAction();
  const paid = booking.paidAmount;
  // A cheque the bank has not cleared cannot be given back yet, only promised.
  const refund = useRefundChoice({ now: subtractMoney(paid, booking.pendingAmount), whole: paid }, booking.paymentMethod);
  const [busy, setBusy] = useState(false);
  const seeCost = useCan()("booking.cost");
  const supplier = useForm<{ kept: string }>({
    resolver: zodResolver(z.object({ kept: amountText(() => t("supplierKept")) })),
    // A confirmed booking keeps its cost unless told otherwise; one still pending was never confirmed with the supplier.
    defaultValues: { kept: booking.status === "pending" ? "0" : String(booking.cost ?? 0) },
  });

  const cancel = async (body: RefundBody & { supplierKept?: number }) => {
    setBusy(true);
    const result = await run((save) => save.post(`/bookings/${booking.id}/cancel`, { ...body, paidAmount: paid }), {
      success: t("done", { reference: booking.reference }),
      invalidate: BOOKING_KEYS,
    });
    setBusy(false);
    if (result.over) onDone();
  };

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!seeCost) return refund.submit(cancel);
        void supplier.handleSubmit(({ kept }) => refund.submit((body) => cancel({ ...body, supplierKept: Number(kept) })))();
      }}
    >
      <DialogHeader>
        <DialogTitle>{t("title", { reference: booking.reference })}</DialogTitle>
        <DialogDescription>
          {paid > 0 ? t("paid", { name: booking.customerName, amount: money(paid) }) : t("unpaid", { name: booking.customerName })}
        </DialogDescription>
      </DialogHeader>

      {booking.pendingAmount > 0 && (
        <p className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-xs text-orange-800">
          {t("pending", { amount: money(booking.pendingAmount) })}
        </p>
      )}
      <RefundChoice refund={refund} />
      {seeCost && (
        <TextField
          control={supplier.control}
          name="kept"
          label={t("supplierKept")}
          description={t("supplierKeptHelp")}
          inputMode="decimal"
          dir="ltr"
          autoComplete="off"
        />
      )}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          {common("back")}
        </Button>
        <Button type="submit" variant="destructive" disabled={refund.choice === null || busy}>
          {busy && <Loader2 className="animate-spin" aria-hidden />}
          {t("submit")}
        </Button>
      </DialogFooter>
    </form>
  );
}
