"use client";

import { useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { useTranslations } from "use-intl";
import { RefundChoice, useRefundChoice } from "@/components/payments/RefundChoice";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogCancel, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useTyped } from "@/components/ui/window-guard";
import { useApiAction } from "@/lib/api/queries";
import type { AgreedTerms, Pilgrim, UmrahBooking } from "@/lib/api/types";
import { isolated, subtractMoney } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { leftWithoutMahram } from "@/lib/umrah/mahram";
import { isClaimable } from "@/lib/umrah/terms";
import { WithdrawalTerms, useWithdrawalTerms, type AppliedTerms, type Settlement } from "./WithdrawalTerms";
import { UMRAH_KEYS } from "./umrah-utils";

/**
 * Frees the places of one or more pilgrims of a booking. The cancellation
 * terms say what the agency keeps. Without terms, money paid beyond the price
 * of those who stay is refunded or kept, as staff decide.
 */
export function WithdrawDialog({
  booking,
  pilgrims,
  onClose,
}: {
  booking: UmrahBooking | null;
  /** Everyone on the programme: some may travel with a person of this booking. */
  pilgrims: Pilgrim[];
  onClose: () => void;
}) {
  return (
    <Dialog open={booking !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
        {booking && <Withdraw key={booking.id} booking={booking} everyone={pilgrims} onDone={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function Withdraw({ booking, everyone, onDone }: { booking: UmrahBooking; everyone: Pilgrim[]; onDone: () => void }) {
  const t = useTranslations("umrah.withdraw");
  const common = useTranslations("common");
  const money = useMoney();
  const pilgrims = everyone.filter((p) => p.bookingId === booking.id);
  const [leaving, setLeaving] = useState<ReadonlySet<string>>(new Set(pilgrims.length === 1 ? [pilgrims[0].id] : []));
  const left = pilgrims.filter((p) => leaving.has(p.id));

  const toggle = (id: string) => {
    const next = new Set(leaving);
    if (!next.delete(id)) next.add(id);
    setLeaving(next);
  };

  // What the terms keep from those chosen, counted in centimes.
  const { terms, withdrawal } = booking;
  const applied: AppliedTerms | null =
    terms && withdrawal
      ? {
          step: withdrawal.step,
          base: terms.base,
          fee: left.reduce((sum, p) => sum + Math.round((withdrawal.fees[p.id] ?? 0) * 100), 0) / 100,
        }
      : null;
  // The amounts to decide on change with the people chosen: the choice starts again.
  const key = [...leaving].sort().join();
  const settle = { booking, leaving: left, onDone };

  return (
    <div className="space-y-4">
      <DialogHeader>
        {/* Room for the close button on a phone. */}
        <DialogTitle className="pe-8 leading-snug">{t("title", { reference: booking.reference })}</DialogTitle>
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
      {leftWithoutMahram(left, everyone).map(({ mahram, staying }) => (
        <p key={mahram.id} role="status" className="rounded-xl border border-orange-200 bg-orange-50 p-3 text-sm text-orange-800">
          {t("mahram", { name: isolated(mahram.name), names: staying.map((p) => isolated(p.name)).join(common("comma")) })}
        </p>
      ))}

      {applied && terms ? (
        <SettleByTerms key={key} {...settle} applied={applied} claim={terms.claim} someoneStays={left.length < pilgrims.length} />
      ) : (
        <SettleFreely key={key} {...settle} />
      )}
    </div>
  );
}

interface SettleProps {
  booking: UmrahBooking;
  /** Those who leave; empty until someone is chosen. */
  leaving: Pilgrim[];
  onDone: () => void;
}

/** The programme has cancellation steps: they say what is kept, and only someone who may refund decides otherwise. */
function SettleByTerms({
  applied,
  claim,
  someoneStays,
  ...props
}: SettleProps & { applied: AppliedTerms; claim: AgreedTerms["claim"]; someoneStays: boolean }) {
  const { booking, leaving } = props;
  const settling = { booking, leaving: leaving.map((p) => p.price), claimable: isClaimable(claim, someoneStays) };
  const terms = useWithdrawalTerms(settling, applied, booking.paymentMethod);
  return (
    <WithdrawForm {...props} ready onSubmit={terms.submit}>
      <WithdrawalTerms terms={terms} />
    </WithdrawForm>
  );
}

/** No cancellation steps: staff decide on the money paid beyond the price of those who stay. */
function SettleFreely(props: SettleProps) {
  const t = useTranslations("umrah.withdraw");
  const money = useMoney();
  const { booking, leaving } = props;
  // Counted in centimes, so decimal prices subtract exactly (the API checks it again).
  const freed = leaving.reduce((sum, p) => sum + Math.round(p.price * 100), 0);
  const balance = Math.round(booking.total * 100) - freed - Math.round(booking.paidAmount * 100);
  const extra = Math.max(0, -balance) / 100;
  // A cheque the bank has not cleared cannot be given back yet, only promised.
  const now = Math.min(extra, subtractMoney(booking.paidAmount, booking.pendingAmount));
  const stillDue = Math.max(0, balance) / 100;
  const refund = useRefundChoice({ now, whole: extra }, booking.paymentMethod);
  return (
    <WithdrawForm {...props} ready={refund.choice !== null} onSubmit={refund.submit}>
      <p className="text-sm">
        {extra > 0 ? t("extra", { amount: money(extra) }) : stillDue > 0 ? t("stillDue", { amount: money(stillDue) }) : t("settled")}
      </p>
      <RefundChoice refund={refund} />
    </WithdrawForm>
  );
}

/** Without terms, only the refund and its method are decided. */
type SettlementBody = Pick<Settlement, "refundAmount" | "method"> & Partial<Settlement>;

/** The buttons around either way to settle, and the request itself. */
function WithdrawForm({
  booking,
  leaving,
  onDone,
  ready,
  onSubmit,
  children,
}: SettleProps & {
  /** The choice about the money is made. */
  ready: boolean;
  onSubmit: (send: (body: SettlementBody) => Promise<void>) => void;
  children: ReactNode;
}) {
  const t = useTranslations("umrah.withdraw");
  const common = useTranslations("common");
  const run = useApiAction();
  const [busy, setBusy] = useState(false);
  useTyped(false, busy);

  const send = async (body: SettlementBody) => {
    setBusy(true);
    const withdrawal = { pilgrimIds: leaving.map((p) => p.id), paidAmount: booking.paidAmount, ...body };
    const result = await run((save) => save.post(`/umrah/bookings/${booking.id}/withdraw`, withdrawal), {
      success: t("done"),
      invalidate: UMRAH_KEYS,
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
        onSubmit(send);
      }}
    >
      {leaving.length > 0 && children}
      <DialogFooter>
        <DialogCancel>{common("back")}</DialogCancel>
        <Button type="submit" variant="destructive" disabled={leaving.length === 0 || !ready || busy}>
          {busy && <Loader2 className="animate-spin" aria-hidden />}
          {t("submit")}
        </Button>
      </DialogFooter>
    </form>
  );
}
