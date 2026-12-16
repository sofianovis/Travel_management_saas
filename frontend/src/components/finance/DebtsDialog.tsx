"use client";

import { useState } from "react";
import { MessageCircle, Wallet } from "lucide-react";
import { PaymentDialog } from "@/components/payments/PaymentDialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useDebts } from "@/lib/api/queries";
import type { Debt } from "@/lib/api/types";
import { formatMoney, whatsappUrl } from "@/lib/format";
import { BOOKING_TYPE_LABELS } from "@/lib/labels";
import { FINANCE_KEYS, paymentEndpoint } from "./finance-utils";

/** Every booking with money still due, general and Umrah, with a payment button on each. */
export function DebtsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data: debts, isError } = useDebts(undefined, open);
  const [paying, setPaying] = useState<Debt | null>(null);
  // Added up in centimes, so decimal amounts add exactly.
  const total = (debts ?? []).reduce((sum, d) => sum + Math.round(d.remaining * 100), 0) / 100;

  return (
    <>
      <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
        <DialogContent className="max-h-[92vh] grid-cols-[minmax(0,1fr)] grid-rows-[auto_1fr] overflow-hidden sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>متابعة الديون</DialogTitle>
            <DialogDescription>
              {debts?.length ? `حجوزات غير مسددة: ${debts.length}. مجموع المتبقي: ${formatMoney(total)}.` : "الحجوزات التي لم تُسدد بالكامل."}
            </DialogDescription>
          </DialogHeader>
          <div className="overflow-auto">
            <Table>
              <TableHeader>
                <TableRow className="text-xs text-muted-foreground">
                  <TableHead>العميل</TableHead>
                  <TableHead>الحجز</TableHead>
                  <TableHead>السعر</TableHead>
                  <TableHead>المدفوع</TableHead>
                  <TableHead>المتبقي</TableHead>
                  <TableHead className="text-center">الإجراءات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {!debts ? (
                  <TableRow>
                    <TableCell colSpan={6}>{isError ? "تعذر تحميل الديون." : <Skeleton className="h-24 w-full" />}</TableCell>
                  </TableRow>
                ) : debts.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                      لا توجد ديون: كل الحجوزات مسددة.
                    </TableCell>
                  </TableRow>
                ) : (
                  debts.map((d) => <DebtRow key={d.id} debt={d} onPay={() => setPaying(d)} />)
                )}
              </TableBody>
            </Table>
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
  const reminder = whatsappUrl(
    d.phone,
    [`مرحباً بك ${d.customerName}،`, `نذكركم بالمبلغ المتبقي على الحجز ${d.reference}: ${formatMoney(d.remaining)}.`, "شكراً لكم."].join("\n"),
  );
  return (
    <TableRow>
      <TableCell>
        <p className="font-bold text-gray-900">{d.customerName}</p>
        <p dir="ltr" className="text-end font-mono text-xs text-gray-500">
          {d.phone ?? "—"}
        </p>
      </TableCell>
      <TableCell>
        <p className="text-sm">
          {d.bookingType ? BOOKING_TYPE_LABELS[d.bookingType] : "عمرة"}{" "}
          <span dir="ltr" className="font-mono text-xs font-bold">
            {d.reference}
          </span>
        </p>
        <p className="text-xs text-gray-500">{[d.title, d.date].filter(Boolean).join(" · ")}</p>
      </TableCell>
      <TableCell>{formatMoney(d.total)}</TableCell>
      <TableCell className="text-green-700">
        {formatMoney(d.paidAmount)}
        {d.pendingAmount > 0 && <p className="text-xs text-orange-700">قيد التحصيل: {formatMoney(d.pendingAmount)}</p>}
      </TableCell>
      <TableCell className="font-bold text-red-600">{formatMoney(d.remaining)}</TableCell>
      <TableCell>
        <div className="flex items-center justify-center gap-1">
          <Button size="sm" variant="outline" onClick={onPay} aria-label={`تسجيل دفعة على الحجز ${d.reference}`}>
            <Wallet aria-hidden /> دفعة
          </Button>
          {reminder && (
            <Button asChild variant="ghost" size="icon-sm" title="تذكير عبر واتساب" className="hover:bg-green-50 hover:text-green-700">
              <a href={reminder} target="_blank" rel="noreferrer" aria-label={`تذكير ${d.customerName} عبر واتساب`}>
                <MessageCircle aria-hidden />
              </a>
            </Button>
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}
