"use client";

import { CardCell, CardRow, CardTable, CardTableBody, CardTableHeader, CardTableStatus } from "@/components/data/CardTable";
import { Edit2, Eye, Phone, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TableHead } from "@/components/ui/table";
import type { Customer } from "@/lib/api/types";
import { cn } from "cn";
import { whatsappUrl } from "@/lib/format";
import { CustomerTypeBadge, passportState } from "./customer-utils";

/** One page of customers. Actions are always visible (touch screens, keyboards). */
export function CustomerTable({
  customers,
  loading,
  onView,
  onEdit,
  onDelete,
}: {
  customers: Customer[];
  loading: boolean;
  onView: (customer: Customer) => void;
  onEdit: (customer: Customer) => void;
  /** Left out for users who may not delete (the API allows agency admins only). */
  onDelete?: (customer: Customer) => void;
}) {
  return (
    <CardTable className="min-h-[400px]">
      <CardTableHeader>
        <TableHead className="px-6">العميل (عربي / لاتيني)</TableHead>
        <TableHead>التصنيف</TableHead>
        <TableHead>الجواز والهوية</TableHead>
        <TableHead>الميلاد والزمرة</TableHead>
        <TableHead>التواصل</TableHead>
        <TableHead className="text-center">الإجراءات</TableHead>
      </CardTableHeader>
      <CardTableBody>
        {customers.length === 0 ? (
          <CardTableStatus loading={loading} columns={6} rows={6} empty="لا يوجد عملاء مطابقون للبحث." />
        ) : (
          customers.map((c) => {
            const corporate = c.type === "Corporate";
            const passport = passportState(c.passportExpiry);
            const whatsapp = whatsappUrl(c.whatsapp || c.phone);
            return (
              <CardRow key={c.id} className={cn(loading && "opacity-60")}>
                <CardCell layout="title" className="px-6">
                  <button type="button" onClick={() => onView(c)} className="text-start font-bold text-gray-900 hover:text-primary">
                    {c.name}
                  </button>
                  <p dir="ltr" className="mt-0.5 text-page-start font-mono text-xs tracking-wider text-gray-500 uppercase">
                    {c.nameLatin || "—"}
                  </p>
                </CardCell>
                <CardCell label="التصنيف">
                  <CustomerTypeBadge type={c.type} />
                </CardCell>
                <CardCell label="الجواز والهوية" className="text-xs">
                  {corporate ? (
                    <span className="text-gray-500">حساب شركة</span>
                  ) : (
                    <>
                      <p className="mb-0.5 font-bold text-gray-900">
                        جواز: <span className="font-mono">{c.passport || "—"}</span>
                      </p>
                      <p className="mb-0.5 text-gray-500">
                        NIN: <span className="font-mono">{c.nin || "—"}</span>
                      </p>
                      <p
                        className={cn(
                          "text-xs font-bold",
                          passport === "expired" ? "text-red-700" : passport === "soon" ? "text-red-600" : "text-gray-500",
                        )}
                      >
                        ينتهي: <span dir="ltr">{c.passportExpiry || "—"}</span>
                        {passport === "expired" && " (منتهي)"}
                      </p>
                    </>
                  )}
                </CardCell>
                <CardCell label="الميلاد والزمرة" className="text-xs">
                  {corporate ? (
                    <span className="text-gray-500">—</span>
                  ) : (
                    <>
                      <p dir="ltr" className="mb-0.5 text-page-start font-bold text-gray-900">
                        {c.dateOfBirth || "—"}
                      </p>
                      <p className="mb-0.5 text-gray-600">{c.nationality || "—"}</p>
                      <p className="font-bold text-red-600">
                        الزمرة:{" "}
                        <span dir="ltr" className="font-mono">
                          {c.bloodType || "?"}
                        </span>
                      </p>
                    </>
                  )}
                </CardCell>
                <CardCell label="التواصل">
                  {whatsapp ? (
                    <a
                      href={whatsapp}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex w-max items-center gap-2 rounded-lg border border-gray-100 bg-gray-50 px-3 py-1.5 text-sm text-gray-600 transition hover:bg-green-50 hover:text-green-700"
                      aria-label={`مراسلة ${c.name} على واتساب`}
                    >
                      <Phone aria-hidden className="size-3.5" />
                      <span dir="ltr" className="font-mono">
                        {c.phone || c.whatsapp}
                      </span>
                    </a>
                  ) : (
                    <span className="text-xs text-gray-500">بدون هاتف</span>
                  )}
                  {c.email && <p className="mt-1 max-w-[140px] truncate text-xs text-gray-500">{c.email}</p>}
                </CardCell>
                <CardCell layout="actions">
                  <div className="flex items-center justify-center gap-1">
                    <Button variant="ghost" size="icon-sm" onClick={() => onView(c)} aria-label={`عرض بطاقة ${c.name}`} title="عرض البطاقة">
                      <Eye aria-hidden />
                    </Button>
                    <Button variant="ghost" size="icon-sm" onClick={() => onEdit(c)} aria-label={`تعديل ${c.name}`} title="تعديل">
                      <Edit2 aria-hidden />
                    </Button>
                    {onDelete && (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => onDelete(c)}
                        aria-label={`حذف ${c.name}`}
                        title="حذف"
                        className="hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 aria-hidden />
                      </Button>
                    )}
                  </div>
                </CardCell>
              </CardRow>
            );
          })
        )}
      </CardTableBody>
    </CardTable>
  );
}
