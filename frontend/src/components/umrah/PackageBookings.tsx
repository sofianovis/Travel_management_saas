"use client";

import { CardCell, CardRow, CardTable, CardTableBody, CardTableHeader } from "@/components/data/CardTable";
import { MessageCircle, UserMinus, Wallet } from "lucide-react";
import { PaymentBadge } from "@/components/bookings/booking-utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TableHead } from "@/components/ui/table";
import type { UmrahBooking, UmrahPackageDetail } from "@/lib/api/types";
import { businessToday, formatMoney } from "@/lib/format";
import { bookingMessageUrl } from "./umrah-utils";

/** The package's bookings: who pays, for whom, and what is still due. */
export function PackageBookings({
  pkg,
  onPay,
  onWithdraw,
}: {
  pkg: UmrahPackageDetail;
  onPay: (booking: UmrahBooking) => void;
  onWithdraw: (booking: UmrahBooking) => void;
}) {
  if (pkg.bookings.length === 0) return <p className="py-16 text-center text-sm text-muted-foreground">لا توجد حجوزات في هذا البرنامج بعد.</p>;

  return (
    <CardTable>
      <CardTableHeader>
        <TableHead className="ps-6">رقم الحجز</TableHead>
        <TableHead>العميل الدافع</TableHead>
        <TableHead>المعتمرون</TableHead>
        <TableHead>الثمن</TableHead>
        <TableHead>المدفوع</TableHead>
        <TableHead>المتبقي</TableHead>
        <TableHead className="text-center">الإجراءات</TableHead>
      </CardTableHeader>
      <CardTableBody>
        {pkg.bookings.map((b) => {
          const whatsapp = bookingMessageUrl(b, pkg);
          const names = pkg.pilgrims.filter((p) => p.bookingId === b.id).map((p) => p.name);
          return (
            <CardRow key={b.id}>
              <CardCell layout="title" className="ps-6">
                <p dir="ltr" className="text-page-start font-mono text-sm font-bold text-gray-800">
                  {b.reference}
                </p>
                <p className="mt-0.5 text-xs text-gray-500">
                  <span dir="ltr">{businessToday(new Date(b.createdAt))}</span>
                  {b.createdBy && ` · ${b.createdBy.name}`}
                </p>
              </CardCell>
              <CardCell label="العميل الدافع">
                <p className="font-bold text-gray-900">{b.customer.name}</p>
                {b.customer.phone && (
                  <p dir="ltr" className="mt-0.5 text-page-start font-mono text-xs text-gray-500">
                    {b.customer.phone}
                  </p>
                )}
                {b.notes && (
                  <p className="mt-0.5 max-w-56 truncate text-xs text-gray-500" title={b.notes}>
                    {b.notes}
                  </p>
                )}
              </CardCell>
              <CardCell label="المعتمرون" className="max-w-64 text-xs whitespace-normal text-gray-600">
                {names.length > 0 ? names.join("، ") : <Badge variant="outline">انسحب الجميع</Badge>}
              </CardCell>
              <CardCell label="الثمن">
                <p className="font-bold text-gray-900">{formatMoney(b.total)}</p>
                {b.cancellationFees > 0 && <p className="text-xs text-gray-500">منها رسوم إلغاء: {formatMoney(b.cancellationFees)}</p>}
              </CardCell>
              <CardCell label="المدفوع" className="text-green-700">
                {formatMoney(b.paidAmount)}
                {b.pendingAmount > 0 && <p className="mt-1 text-xs font-medium text-orange-700">قيد التحصيل: {formatMoney(b.pendingAmount)}</p>}
              </CardCell>
              <CardCell label="المتبقي">
                {b.total > 0 && <PaymentBadge status={b.paymentStatus} />}
                {b.remaining > 0 && <p className="mt-1 text-xs font-bold text-red-600">{formatMoney(b.remaining)}</p>}
              </CardCell>
              <CardCell layout="actions">
                <div className="flex items-center justify-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onPay(b)}
                    // Nothing to receive and nothing to give back.
                    disabled={b.remaining <= 0 && b.paidAmount <= 0}
                    aria-label={`مدفوعات الحجز ${b.reference}`}
                  >
                    <Wallet aria-hidden /> دفعة
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onWithdraw(b)}
                    disabled={b.places === 0}
                    aria-label={`انسحاب من الحجز ${b.reference}`}
                    className="hover:bg-red-50 hover:text-red-600"
                  >
                    <UserMinus aria-hidden /> انسحاب
                  </Button>
                  {whatsapp && (
                    <Button variant="ghost" size="icon-sm" asChild className="hover:bg-green-50 hover:text-green-700">
                      <a href={whatsapp} target="_blank" rel="noopener noreferrer" aria-label={`مراسلة ${b.customer.name} على واتساب`} title="واتساب">
                        <MessageCircle aria-hidden />
                      </a>
                    </Button>
                  )}
                </div>
              </CardCell>
            </CardRow>
          );
        })}
      </CardTableBody>
    </CardTable>
  );
}
