"use client";

import { CardCell, CardRow, CardTable, CardTableBody, CardTableHeader, CardTableStatus } from "@/components/data/CardTable";
import { useState } from "react";
import { useTranslations } from "use-intl";
import { MessageCircle, Wallet } from "lucide-react";
import { PaymentDialog } from "@/components/payments/PaymentDialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TableHead } from "@/components/ui/table";
import { useDebts } from "@/lib/api/queries";
import type { Debt } from "@/lib/api/types";
import { whatsappUrl } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { FINANCE_KEYS, paymentEndpoint } from "./finance-utils";

/** Every booking with money still due, general and Umrah, with a payment button on each. */
export function DebtsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations("finance.debts");
  const money = useMoney();
  const { data: debts, isError } = useDebts(undefined, open);
  const [paying, setPaying] = useState<Debt | null>(null);
  // Added up in centimes, so decimal amounts add exactly.
  const total = (debts ?? []).reduce((sum, d) => sum + Math.round(d.remaining * 100), 0) / 100;

  return (
    <>
      <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
        <DialogContent className="max-h-[92dvh] grid-cols-[minmax(0,1fr)] grid-rows-[auto_1fr] overflow-hidden sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>{t("title")}</DialogTitle>
            <DialogDescription>{debts?.length ? t("summary", { count: debts.length, amount: money(total) }) : t("description")}</DialogDescription>
          </DialogHeader>
          <div className="overflow-y-auto">
            <CardTable>
              <CardTableHeader>
                <TableHead>{t("customer")}</TableHead>
                <TableHead>{t("booking")}</TableHead>
                <TableHead>{t("price")}</TableHead>
                <TableHead>{t("paid")}</TableHead>
                <TableHead>{t("due")}</TableHead>
                <TableHead className="text-center">{t("actions")}</TableHead>
              </CardTableHeader>
              <CardTableBody>
                {!debts?.length ? (
                  <CardTableStatus loading={!debts && !isError} columns={6} rows={3} empty={isError ? t("loadFailed") : t("empty")} />
                ) : (
                  debts.map((d) => <DebtRow key={d.id} debt={d} onPay={() => setPaying(d)} />)
                )}
              </CardTableBody>
            </CardTable>
          </div>
        </DialogContent>
      </Dialog>

      <PaymentDialog
        target={
          paying && {
            id: paying.id,
            reference: paying.reference,
            customerName: paying.customerName,
            total: paying.total,
            paid: paying.paidAmount,
            pending: paying.pendingAmount,
            due: paying.remaining,
            method: paying.paymentMethod,
            endpoint: paymentEndpoint(paying),
          }
        }
        invalidate={FINANCE_KEYS}
        onClose={() => setPaying(null)}
      />
    </>
  );
}

function DebtRow({ debt: d, onPay }: { debt: Debt; onPay: () => void }) {
  const t = useTranslations("finance.debts");
  const finance = useTranslations("finance");
  const labels = useTranslations("labels");
  const money = useMoney();
  const reminder = whatsappUrl(
    d.phone,
    [
      finance("reminder.hello", { name: d.customerName }),
      finance("reminder.due", { reference: d.reference, amount: money(d.remaining) }),
      finance("reminder.bye"),
    ].join("\n"),
  );
  return (
    <CardRow>
      <CardCell layout="title">
        <p className="font-bold text-gray-900">{d.customerName}</p>
        <p dir="ltr" className="text-page-start font-mono text-xs text-gray-500">
          {d.phone ?? "—"}
        </p>
      </CardCell>
      <CardCell label={t("booking")}>
        <p className="text-sm">
          {d.bookingType ? labels(`bookingType.${d.bookingType}`) : finance("umrah")}{" "}
          <span dir="ltr" className="font-mono text-xs font-bold">
            {d.reference}
          </span>
        </p>
        <p className="text-xs text-gray-500">
          {/* Isolated, so the date keeps its order next to a title in the other direction. */}
          {d.title && <bdi>{d.title}</bdi>}
          {d.title && d.date && " · "}
          {d.date && (
            <span dir="ltr" className="inline-block">
              {d.date}
            </span>
          )}
        </p>
      </CardCell>
      <CardCell label={t("price")}>{money(d.total)}</CardCell>
      <CardCell label={t("paid")} className="text-green-700">
        {money(d.paidAmount)}
        {d.pendingAmount > 0 && <p className="text-xs text-orange-700">{finance("pending", { amount: money(d.pendingAmount) })}</p>}
      </CardCell>
      <CardCell label={t("due")} className="font-bold text-red-600">
        {money(d.remaining)}
      </CardCell>
      <CardCell layout="actions">
        <div className="flex items-center justify-center gap-1">
          <Button size="sm" variant="outline" onClick={onPay} aria-label={t("payLabel", { reference: d.reference })}>
            <Wallet aria-hidden /> {t("pay")}
          </Button>
          {reminder && (
            <Button asChild variant="ghost" size="icon-sm" title={t("remind")} className="hover:bg-green-50 hover:text-green-700">
              <a href={reminder} target="_blank" rel="noreferrer" aria-label={t("remindLabel", { name: d.customerName })}>
                <MessageCircle aria-hidden />
              </a>
            </Button>
          )}
        </div>
      </CardCell>
    </CardRow>
  );
}
