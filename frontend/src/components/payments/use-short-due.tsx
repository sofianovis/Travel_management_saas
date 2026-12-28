import type { ReactNode } from "react";
import { useTranslations } from "use-intl";
import type { BookingPaymentStatus, DueSummary } from "@/lib/api/types";
import { dayFirst, isolated } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";

interface ShortDue extends DueSummary {
  total: number;
  remaining: number;
  /** Paid, but not by the bank yet: a cheque. */
  pendingAmount: number;
  /** Promised to the customer and not given back yet. */
  refundDue?: number;
  /** Owes nothing more, whatever was paid. */
  cancelled?: boolean;
  paymentStatus?: BookingPaymentStatus;
}

/**
 * The money of a booking in the two lines of a ShortRow, the same in every
 * list: what is left (else its price), and under it what is wrong or comes next.
 */
export function useShortDue(): (due: ShortDue) => { amount: ReactNode; note: ReactNode } {
  const t = useTranslations("payments.short");
  const labels = useTranslations("labels.bookingPaymentStatus");
  const money = useMoney();
  return ({ total, remaining, pendingAmount, refundDue = 0, cancelled = false, paymentStatus, late, next }) => {
    const giveBack = refundDue > 0 && t("giveBack", { amount: money(refundDue) });
    if (cancelled) return { amount: giveBack ? <b className="font-bold">{giveBack}</b> : money(total), note: null };
    const amount = remaining > 0 ? <b className="font-bold">{t("left", { amount: money(remaining) })}</b> : money(total);
    if (late) return { amount, note: <span className="font-bold text-red-700">{t("lateSince", { date: isolated(dayFirst(late.since)) })}</span> };
    if (giveBack) return { amount, note: <span className="font-bold text-orange-700">{giveBack}</span> };
    if (remaining <= 0) {
      // Paid by a cheque the bank has not paid yet: not settled.
      if (pendingAmount > 0) return { amount, note: <span className="font-bold text-orange-700">{t("toCollect")}</span> };
      return { amount, note: total > 0 && <span className="font-medium text-green-700">{labels("paid")}</span> };
    }
    if (next) return { amount, note: t("before", { date: isolated(dayFirst(next.dueOn)) }) };
    return { amount, note: paymentStatus && labels(paymentStatus) };
  };
}
