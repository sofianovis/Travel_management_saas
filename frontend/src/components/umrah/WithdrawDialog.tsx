"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { useTranslations } from "use-intl";
import { RefundChoice, useRefundChoice } from "@/components/payments/RefundChoice";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api } from "@/lib/api/client";
import { useApiAction } from "@/lib/api/queries";
import type { Pilgrim, UmrahBooking } from "@/lib/api/types";
import { subtractMoney } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { UMRAH_KEYS } from "./umrah-utils";

/**
 * Frees the places of one or more pilgrims of a booking. Money paid beyond
 * the price of those who stay is refunded or kept, as staff decide.
 */
export function WithdrawDialog({ booking, pilgrims, onClose }: { booking: UmrahBooking | null; pilgrims: Pilgrim[]; onClose: () => void }) {
  return (
    <Dialog open={booking !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
        {booking && <Withdraw key={booking.id} booking={booking} pilgrims={pilgrims.filter((p) => p.bookingId === booking.id)} onDone={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function Withdraw({ booking, pilgrims, onDone }: { booking: UmrahBooking; pilgrims: Pilgrim[]; onDone: () => void }) {
  const t = useTranslations("umrah.withdraw");
  const common = useTranslations("common");
  const money = useMoney();
  const run = useApiAction();
  const [leaving, setLeaving] = useState<ReadonlySet<string>>(new Set(pilgrims.length === 1 ? [pilgrims[0].id] : []));
  const [busy, setBusy] = useState(false);

  // Counted in centimes, so decimal prices subtract exactly (the API checks it again).
  const freed = pilgrims.filter((p) => leaving.has(p.id)).reduce((sum, p) => sum + Math.round(p.price * 100), 0);
  const balance = Math.round(booking.total * 100) - freed - Math.round(booking.paidAmount * 100);
  // A cheque the bank has not cleared cannot be given back.
  const refundable = Math.min(Math.max(0, -balance) / 100, subtractMoney(booking.paidAmount, booking.pendingAmount));
  const stillDue = Math.max(0, balance) / 100;
  const refund = useRefundChoice(refundable, booking.paymentMethod);

  const toggle = (id: string) => {
    const next = new Set(leaving);
    if (!next.delete(id)) next.add(id);
    setLeaving(next);
    // The amount to decide on changed with it.
    refund.setChoice(null);
  };

  const withdraw = async (body: { refundAmount: number; method: string }) => {
    setBusy(true);
    const result = await run(() => api.post(`/umrah/bookings/${booking.id}/withdraw`, { pilgrimIds: [...leaving], ...body }), {
      success: t("done"),
      invalidate: UMRAH_KEYS,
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
        refund.submit(withdraw);
      }}
    >
      <DialogHeader>
        <DialogTitle>{t("title", { reference: booking.reference })}</DialogTitle>
        <DialogDescription>{t("help")}</DialogDescription>
      </DialogHeader>

      <ul className="divide-y rounded-xl border">
        {pilgrims.map((p) => (
          <li key={p.id}>
            <label className="flex cursor-pointer items-center gap-3 p-3 text-sm">
              <Checkbox checked={leaving.has(p.id)} onCheckedChange={() => toggle(p.id)} />
              <span className="flex-1 font-bold">{p.name}</span>
              <span className="text-muted-foreground">{money(p.price)}</span>
            </label>
          </li>
        ))}
      </ul>

      {leaving.size > 0 && (
        <p className="text-sm">
          {refundable > 0 ? t("extra", { amount: money(refundable) }) : stillDue > 0 ? t("stillDue", { amount: money(stillDue) }) : t("settled")}
        </p>
      )}
      {leaving.size > 0 && <RefundChoice refund={refund} />}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          {common("back")}
        </Button>
        <Button type="submit" variant="destructive" disabled={leaving.size === 0 || refund.choice === null || busy}>
          {busy && <Loader2 className="animate-spin" aria-hidden />}
          {t("submit")}
        </Button>
      </DialogFooter>
    </form>
  );
}
