"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, Download, Edit2, MessageCircle, Printer, UserPlus } from "lucide-react";
import { PaymentDialog } from "@/components/payments/PaymentDialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { errorMessage } from "@/lib/api/client";
import { useUmrahPackage } from "@/lib/api/queries";
import type { UmrahBooking, UmrahPackageDetail } from "@/lib/api/types";
import { formatMoney } from "@/lib/format";
import { Manifest } from "./Manifest";
import { PackageBookings } from "./PackageBookings";
import { PackageFormDialog } from "./PackageFormDialog";
import { Occupancy, PackageStatusBadge } from "./PackageTable";
import { RoomList } from "./RoomList";
import { UmrahBookingDialog } from "./UmrahBookingDialog";
import { UmrahPrint, type PrintJob } from "./UmrahPrint";
import { WithdrawDialog } from "./WithdrawDialog";
import { UMRAH_KEYS, exportManifestCsv, freeSeats, groupPhones, packageFinance } from "./umrah-utils";

/** One package: its money, bookings, manifest and rooms. */
export function PackageView({ id }: { id: string }) {
  const { data: pkg, error } = useUmrahPackage(id);

  return (
    <div>
      <Button variant="ghost" size="sm" asChild className="mb-4">
        <Link href="/hajj-umrah">
          <ArrowLeft aria-hidden className="rtl:rotate-180" /> كل البرامج
        </Link>
      </Button>
      {pkg ? (
        <PackageContent pkg={pkg} />
      ) : error ? (
        <p role="alert" className="rounded-2xl border bg-card py-16 text-center text-muted-foreground">
          {errorMessage(error, "تعذر تحميل البرنامج")}
        </p>
      ) : (
        <div className="space-y-6">
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-80 w-full" />
        </div>
      )}
    </div>
  );
}

async function copyPhones(pkg: UmrahPackageDetail) {
  const phones = groupPhones(pkg);
  if (phones.length === 0) return void toast.warning("لا توجد أرقام هواتف مسجلة لمعتمري هذه الرحلة");
  try {
    await navigator.clipboard.writeText(phones.join(","));
    toast.success(`تم نسخ الأرقام (${phones.length})`, { description: "الصقها في قائمة بث على واتساب." });
  } catch {
    toast.error("تعذر النسخ إلى الحافظة");
  }
}

function PackageContent({ pkg }: { pkg: UmrahPackageDetail }) {
  const [editing, setEditing] = useState(false);
  const [booking, setBooking] = useState(false);
  const [paying, setPaying] = useState<UmrahBooking | null>(null);
  const [withdrawing, setWithdrawing] = useState<UmrahBooking | null>(null);
  const [printing, setPrinting] = useState<PrintJob | null>(null);

  const money = packageFinance(pkg);
  const empty = pkg.pilgrims.length === 0;
  const blocked = pkg.status !== "open" ? "التسجيل غير مفتوح في هذا البرنامج" : freeSeats(pkg) === 0 ? "البرنامج ممتلئ" : null;

  return (
    <>
      <section className="mb-6 rounded-2xl border border-gray-100 bg-card p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold text-gray-800">{pkg.name}</h1>
              <PackageStatusBadge status={pkg.status} />
            </div>
            <p className="text-sm text-muted-foreground">
              {[
                pkg.departure && `الذهاب: ${pkg.departure}`,
                pkg.returnDate && `العودة: ${pkg.returnDate}`,
                pkg.flight,
                pkg.makkahHotel && `مكة: ${pkg.makkahHotel}`,
                pkg.madinahHotel && `المدينة: ${pkg.madinahHotel}`,
                pkg.guideName && `المشرف: ${pkg.guideName}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <div className="max-w-56">
              <Occupancy pkg={pkg} />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setBooking(true)} disabled={blocked !== null} title={blocked ?? undefined}>
              <UserPlus aria-hidden /> حجز جديد
            </Button>
            <Button variant="outline" onClick={() => setEditing(true)}>
              <Edit2 aria-hidden /> تعديل
            </Button>
            <Button variant="outline" disabled={empty} onClick={() => setPrinting({ kind: "manifest" })}>
              <Printer aria-hidden /> طباعة القائمة
            </Button>
            <Button variant="outline" disabled={empty} onClick={() => exportManifestCsv(pkg)}>
              <Download aria-hidden /> تصدير Excel
            </Button>
            <Button variant="outline" disabled={empty} onClick={() => void copyPhones(pkg)}>
              <MessageCircle aria-hidden /> نسخ الأرقام
            </Button>
          </div>
        </div>
        <dl className="mt-6 grid grid-cols-2 gap-4 border-t pt-4 md:grid-cols-5">
          <Figure label="ثمن الحجوزات" value={money.revenue} />
          <Figure label="المدفوع" value={money.collected} className="text-green-700" />
          <Figure label="المتبقي على العملاء" value={money.outstanding} className={money.outstanding > 0 ? "text-red-600" : undefined} />
          <Figure label="التكلفة المتوقعة" value={money.cost} />
          <Figure label="الربح المتوقع" value={money.profit} className={money.profit < 0 ? "text-red-600" : "text-green-700"} />
        </dl>
      </section>

      <section className="overflow-hidden rounded-2xl border border-gray-100 bg-card shadow-sm">
        <Tabs defaultValue="bookings">
          <div className="border-b bg-muted/50 p-4">
            <TabsList>
              <TabsTrigger value="bookings">الحجوزات ({pkg.bookings.length})</TabsTrigger>
              <TabsTrigger value="manifest">المعتمرون ({pkg.pilgrims.length})</TabsTrigger>
              <TabsTrigger value="rooms">الغرف</TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="bookings">
            <PackageBookings pkg={pkg} onPay={setPaying} onWithdraw={setWithdrawing} />
          </TabsContent>
          <TabsContent value="manifest">
            <Manifest pkg={pkg} onContract={(pilgrim) => setPrinting({ kind: "contract", pilgrim })} />
          </TabsContent>
          <TabsContent value="rooms">
            <RoomList pilgrims={pkg.pilgrims} />
          </TabsContent>
        </Tabs>
      </section>

      <PackageFormDialog target={editing ? { kind: "edit", pkg } : null} onClose={() => setEditing(false)} />
      <UmrahBookingDialog packageId={booking ? pkg.id : null} onClose={() => setBooking(false)} />
      <PaymentDialog
        target={
          paying && {
            id: paying.id,
            reference: paying.reference,
            customerName: paying.customer.name,
            total: paying.total,
            paid: paying.paidAmount,
            pending: paying.pendingAmount,
            due: paying.remaining,
            method: paying.paymentMethod,
            endpoint: `/umrah/bookings/${paying.id}/payments`,
          }
        }
        invalidate={UMRAH_KEYS}
        onClose={() => setPaying(null)}
      />
      <WithdrawDialog booking={withdrawing} pilgrims={pkg.pilgrims} onClose={() => setWithdrawing(null)} />
      {printing && <UmrahPrint job={printing} pkg={pkg} onDone={() => setPrinting(null)} />}
    </>
  );
}

function Figure({ label, value, className }: { label: string; value: number; className?: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={`text-lg font-bold ${className ?? "text-gray-900"}`}>{formatMoney(value)}</dd>
    </div>
  );
}
