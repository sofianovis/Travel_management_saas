"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { useTranslations } from "use-intl";
import { RefundChoice, useRefundChoice } from "@/components/payments/RefundChoice";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api } from "@/lib/api/client";
import { useApiAction } from "@/lib/api/queries";
import type { Booking } from "@/lib/api/types";
import { subtractMoney } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { BOOKING_KEYS } from "./booking-utils";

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
  const t = useTranslations("bookings.cancel");
  const common = useTranslations("common");
  const money = useMoney();
  const run = useApiAction();
  const paid = booking.paidAmount;
  // A cheque the bank has not cleared cannot be given back.
  const refund = useRefundChoice(subtractMoney(paid, booking.pendingAmount), booking.paymentMethod);
  const [busy, setBusy] = useState(false);

  const cancel = async (body: { refundAmount: number; method: string }) => {
    setBusy(true);
    const result = await run(() => api.post(`/bookings/${booking.id}/cancel`, body), {
      success: t("done", { reference: booking.reference }),
      invalidate: BOOKING_KEYS,
    });
    setBusy(false);
    if (result.ok) onDone();
  };

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        refund.submit(cancel);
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
