"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Activity,
  Briefcase,
  CheckCircle,
  Copy,
  CreditCard,
  Edit2,
  FileText,
  History,
  Phone,
  PlaneTakeoff,
  ShieldAlert,
  User,
  Users2,
  X,
} from "lucide-react";
import { SecureImage } from "@/components/SecureImage";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useCustomer, useCustomerSummary } from "@/lib/api/queries";
import type { CustomerDetail, TransactionType } from "@/lib/api/types";
import { familyMembersOf } from "@/lib/family";
import { isPdf, openFile } from "@/lib/files";
import { BLACKLIST_TAG } from "@/lib/forms/customer";
import { formatMoney as money, whatsappUrl } from "@/lib/format";
import {
  GENDER_LABELS,
  PAYMENT_METHOD_LABELS,
  ROOM_TYPE_LABELS,
  TRANSACTION_CATEGORY_LABELS,
  TRANSACTION_STATUS_LABELS,
  VISA_STATUS_LABELS,
} from "@/lib/labels";
import { cn } from "cn";
import { CustomerTypeBadge, passportState } from "./customer-utils";

/** Read-only customer card: identity, trips, money, family, contact, health, notes, files. */
export function CustomerProfileDialog({
  customerId,
  onClose,
  onEdit,
}: {
  customerId: string | null;
  onClose: () => void;
  onEdit: (customer: CustomerDetail) => void;
}) {
  const { data: customer, isError } = useCustomer(customerId);

  return (
    <Dialog open={customerId !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent showCloseButton={!customer} className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        {!customer ? (
          <div className="space-y-4 p-6">
            <DialogTitle className="sr-only">بطاقة العميل</DialogTitle>
            {isError ? <p className="text-center text-muted-foreground">تعذر تحميل بيانات العميل.</p> : <Skeleton className="h-40 w-full" />}
          </div>
        ) : (
          <Profile customer={customer} onEdit={() => onEdit(customer)} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function Profile({ customer, onEdit }: { customer: CustomerDetail; onEdit: () => void }) {
  const { data: everyone = [] } = useCustomerSummary();
  const family = familyMembersOf(customer, everyone);
  // Voided entries and cheques that are pending or bounced are listed, not counted.
  const totalOf = (type: TransactionType) =>
    customer.financeTransactions.filter((t) => t.type === type && t.status === "confirmed").reduce((sum, t) => sum + t.amount, 0);
  const income = totalOf("income");
  const refunds = totalOf("expense");
  const whatsapp = whatsappUrl(customer.whatsapp || customer.phone);

  return (
    <>
      <header className="shrink-0 bg-gradient-to-l from-gray-900 to-gray-800 p-6 text-white">
        <div className="flex items-start gap-6">
          <div className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-4 border-white/20 bg-gray-100">
            {customer.photoFile ? (
              <SecureImage
                fileId={customer.photoFile.id}
                alt={`الصورة الشخصية لـ ${customer.name}`}
                className="size-full object-cover"
                fallback={<User size={40} className="text-gray-500" />}
              />
            ) : (
              <User size={40} className="text-gray-500" aria-hidden />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="mb-2 flex flex-wrap items-center gap-3">
              <DialogTitle className="text-2xl font-bold text-white">{customer.name}</DialogTitle>
              <CustomerTypeBadge type={customer.type} />
            </div>
            <DialogDescription dir="ltr" className="mb-3 text-page-start font-mono tracking-widest text-gray-300 uppercase">
              {customer.nameLatin || "—"}
            </DialogDescription>
            <div className="flex flex-wrap gap-2">
              {customer.tags.map((tag) => (
                <span key={tag} className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs">
                  #{tag}
                </span>
              ))}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button variant="secondary" size="sm" onClick={onEdit}>
              <Edit2 aria-hidden /> تعديل
            </Button>
            {/* The dialog's own close button is dark and would vanish on this header. */}
            <DialogClose asChild>
              <Button variant="ghost" size="icon-sm" aria-label="إغلاق" className="text-white hover:bg-white/20 hover:text-white">
                <X aria-hidden />
              </Button>
            </DialogClose>
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto bg-gray-50 p-6">
        {customer.tags.includes(BLACKLIST_TAG) && (
          <div role="alert" className="mb-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4">
            <ShieldAlert className="mt-0.5 shrink-0 text-red-600" size={24} aria-hidden />
            <div>
              <p className="text-sm font-bold text-red-900">تنبيه: عميل محظور</p>
              <p className="mt-1 text-xs text-red-700">هذا العميل مدرج في القائمة السوداء للوكالة؛ لا يمكن حجزه في رحلات العمرة.</p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="space-y-6 md:col-span-2">
            <Section icon={<Briefcase className="text-primary" />} title="بيانات جواز السفر والهوية">
              <div className="grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3">
                <Item label="رقم الجواز" copy={customer.passport} mono>
                  {customer.passport}
                </Item>
                <Item label="تاريخ الإصدار" ltr>
                  {customer.passportIssue}
                </Item>
                <Item label="تاريخ الانتهاء" ltr danger={passportState(customer.passportExpiry) !== null}>
                  {customer.passportExpiry}
                </Item>
                <Item label="الرقم الوطني (NIN)" copy={customer.nin} mono>
                  {customer.nin}
                </Item>
                <Item label="تاريخ الميلاد" ltr>
                  {customer.dateOfBirth}
                </Item>
                <Item label="الجنسية">{customer.nationality}</Item>
              </div>
            </Section>

            <Section icon={<History className="text-blue-500" />} title="رحلات العمرة">
              {customer.pilgrims.length === 0 ? (
                <Empty icon={<PlaneTakeoff />}>هذا العميل غير مسجل في أي رحلة عمرة.</Empty>
              ) : (
                <ul className="space-y-3">
                  {customer.pilgrims.map((trip) => (
                    <li key={trip.id} className="flex items-center justify-between rounded-xl border border-gray-100 bg-gray-50 p-3">
                      <div>
                        <Link href={`/hajj-umrah/${trip.package.id}`} className="text-sm font-bold text-gray-800 hover:text-primary">
                          {trip.package.name}
                        </Link>
                        <p className="mt-0.5 text-xs text-gray-500">
                          الذهاب: <span dir="ltr">{trip.package.departure ?? "—"}</span> • غرفة {ROOM_TYPE_LABELS[trip.roomType]}
                        </p>
                      </div>
                      <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-bold text-green-700">
                        التأشيرة: {VISA_STATUS_LABELS[trip.visaStatus]}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {customer.umrahBookings.length > 0 && (
                <div className="mt-4 border-t border-gray-100 pt-4">
                  <h4 className="mb-2 text-xs font-bold text-gray-500">حجوزات عمرة يدفعها</h4>
                  <ul className="space-y-2">
                    {customer.umrahBookings.map((booking) => (
                      <li key={booking.id} className="flex items-center justify-between gap-3 text-sm">
                        <Link href={`/hajj-umrah/${booking.package.id}`} className="hover:text-primary">
                          <span dir="ltr" className="font-mono font-bold">
                            {booking.reference}
                          </span>{" "}
                          {booking.package.name} (عدد المعتمرين: {booking.places})
                        </Link>
                        <span className={booking.remaining > 0 ? "font-bold text-red-600" : "text-green-700"}>
                          {booking.remaining > 0 ? `المتبقي: ${money(booking.remaining)}` : "مسدد"}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Section>

            <Section icon={<CreditCard className="text-green-500" />} title="الذمة المالية">
              {customer.financeTransactions.length === 0 ? (
                <Empty icon={<CreditCard />}>لا توجد حركات مالية مسجلة لهذا العميل.</Empty>
              ) : (
                <>
                  <div className="mb-4 grid grid-cols-3 gap-3 text-center">
                    <Amount label="المدفوعات" value={money(income)} tone="border-green-100 bg-green-50 text-green-900" />
                    <Amount label="المسترد" value={money(refunds)} tone="border-red-100 bg-red-50 text-red-900" />
                    <Amount label="الصافي" value={money(income - refunds)} tone="border-blue-100 bg-blue-50 text-blue-900" />
                  </div>
                  <ul className="space-y-2">
                    {customer.financeTransactions.map((trx) => (
                      <li key={trx.id} className="flex items-center justify-between rounded-lg border border-gray-100 bg-gray-50 p-3">
                        <div>
                          <p className="text-sm font-bold text-gray-900">
                            {TRANSACTION_CATEGORY_LABELS[trx.category]}{" "}
                            {trx.notes && <span className="text-xs font-normal text-gray-500">({trx.notes})</span>}
                          </p>
                          <p dir="ltr" className="mt-0.5 text-page-start text-xs text-gray-500">
                            {[trx.date, PAYMENT_METHOD_LABELS[trx.method], trx.ref].filter(Boolean).join(" • ")}
                          </p>
                          {trx.status !== "confirmed" && (
                            <p className="mt-0.5 text-xs font-bold text-orange-700">{TRANSACTION_STATUS_LABELS[trx.status]}</p>
                          )}
                        </div>
                        <span
                          className={cn(
                            "rounded-full px-3 py-1 text-sm font-bold",
                            trx.type === "income" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700",
                            trx.status !== "confirmed" && "bg-gray-100 text-gray-500",
                            trx.status === "voided" && "line-through",
                          )}
                        >
                          {trx.type === "income" ? "+" : "−"}
                          {money(trx.amount)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </Section>

            <Section icon={<Users2 className="text-amber-500" />} title="أفراد العائلة">
              {family.length === 0 ? (
                <Empty icon={<Users2 />}>هذا العميل غير مرتبط بأفراد آخرين.</Empty>
              ) : (
                <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {family.map((member) => (
                    <li key={member.id} className="rounded-lg border border-gray-100 bg-gray-50 p-3">
                      <p className="text-sm font-bold text-gray-800">{member.name}</p>
                      <p className="text-xs text-gray-500">
                        {member.familyRelation || "قريب"} • <span dir="ltr">{member.phone || "بدون هاتف"}</span>
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          </div>

          <div className="space-y-6">
            <Section icon={<Phone className="text-green-500" />} title="بيانات التواصل">
              <div className="space-y-4">
                <Item label="رقم الهاتف" ltr mono>
                  {customer.phone}
                </Item>
                {whatsapp && (
                  <a
                    href={whatsapp}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block text-xs font-bold text-green-700 hover:underline"
                  >
                    مراسلة على واتساب
                  </a>
                )}
                {customer.email && (
                  <Item label="البريد الإلكتروني" ltr>
                    {customer.email}
                  </Item>
                )}
                <Item label="العنوان">{[customer.address, customer.wilaya].filter(Boolean).join(" - ")}</Item>
              </div>
            </Section>

            <Section icon={<Activity className="text-red-600" />} title="الحالة الصحية والمحرم">
              <div className="space-y-4">
                <Item label="الجنس">{customer.gender ? GENDER_LABELS[customer.gender] : null}</Item>
                <Item label="فصيلة الدم" ltr mono>
                  {customer.bloodType}
                </Item>
                {customer.gender === "female" && customer.mahramName && (
                  <Item label={`المحرم${customer.mahramRelation ? ` (${customer.mahramRelation})` : ""}`}>{customer.mahramName}</Item>
                )}
                {customer.healthIssues && <Item label="ملاحظات طبية">{customer.healthIssues}</Item>}
                {customer.notes && <Item label="ملاحظات عامة">{customer.notes}</Item>}
              </div>
            </Section>

            {customer.followUps && customer.followUps.length > 0 && (
              <Section icon={<Activity className="text-blue-500" />} title="أحدث المتابعات">
                <ul className="space-y-3">
                  {customer.followUps.slice(0, 3).map((note) => (
                    <li
                      key={note.id}
                      className={`flex gap-2 rounded-xl border p-3 ${note.isDone ? "border-gray-100 bg-gray-50" : "border-blue-100 bg-blue-50/50"}`}
                    >
                      <CheckCircle size={14} aria-hidden className={`mt-0.5 shrink-0 ${note.isDone ? "text-green-500" : "text-blue-400"}`} />
                      <div>
                        <p className={`text-xs ${note.isDone ? "text-gray-500 line-through" : "font-bold text-gray-800"}`}>{note.text}</p>
                        <p className="mt-1 text-xs text-gray-500">{new Date(note.date).toLocaleString("ar-DZ")}</p>
                      </div>
                    </li>
                  ))}
                </ul>
                {customer.followUps.length > 3 && (
                  <Button variant="link" size="sm" className="mt-2 w-full" onClick={onEdit}>
                    كل المتابعات ({customer.followUps.length})
                  </Button>
                )}
              </Section>
            )}

            <Section icon={<FileText className="text-indigo-500" />} title="صورة الجواز">
              {customer.passportFile ? (
                <div className="flex flex-col gap-2 rounded-xl border border-gray-200 bg-gray-50 p-3">
                  {!isPdf(customer.passportFile) && (
                    <SecureImage
                      fileId={customer.passportFile.id}
                      alt="صورة الجواز"
                      className="h-auto w-full rounded-lg border border-gray-200 object-contain"
                    />
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <p dir="ltr" className="truncate text-xs text-gray-500">
                      {customer.passportFile.originalName}
                    </p>
                    <Button variant="link" size="xs" onClick={() => openFile(customer.passportFile!)}>
                      فتح
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="py-2 text-center text-xs text-gray-500">لا توجد صورة جواز مرفقة</p>
              )}
            </Section>
          </div>
        </div>
      </div>
    </>
  );
}

function Section({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-gray-100 bg-card p-5 shadow-sm">
      <h3 className="mb-4 flex items-center gap-2 border-b border-gray-100 pb-3 text-sm font-bold text-gray-800 [&_svg]:size-4">
        {icon} {title}
      </h3>
      {children}
    </section>
  );
}

function Item({
  label,
  children,
  copy,
  ltr = false,
  mono = false,
  danger = false,
}: {
  label: string;
  children: ReactNode;
  copy?: string | null;
  ltr?: boolean;
  mono?: boolean;
  danger?: boolean;
}) {
  const empty = children === null || children === undefined || children === "";
  return (
    <div>
      <p className={`mb-1 text-xs ${danger ? "text-red-600" : "text-gray-500"}`}>{label}</p>
      <div className="flex items-center gap-2">
        <p
          dir={ltr ? "ltr" : undefined}
          className={`text-sm font-bold ${danger ? "text-red-700" : "text-gray-900"} ${mono ? "font-mono" : ""} ${ltr ? "text-page-start" : ""}`}
        >
          {empty ? "—" : children}
        </p>
        {copy && (
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={`نسخ ${label}`}
            onClick={() => navigator.clipboard.writeText(copy).then(() => toast.success("تم النسخ"))}
          >
            <Copy aria-hidden />
          </Button>
        )}
      </div>
    </div>
  );
}

function Amount({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className={`rounded-lg border p-3 ${tone}`}>
      <p className="mb-1 text-xs font-bold">{label}</p>
      <p className="text-sm font-bold">{value}</p>
    </div>
  );
}

function Empty({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="py-6 text-center text-gray-500 [&_svg]:mx-auto [&_svg]:mb-2 [&_svg]:size-8 [&_svg]:opacity-30">
      {icon}
      <p className="text-sm">{children}</p>
    </div>
  );
}
