"use client";

import { Edit2, Eye, Phone, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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
    <div className="min-h-[400px] overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow className="text-xs text-muted-foreground">
            <TableHead className="px-6">العميل (عربي / لاتيني)</TableHead>
            <TableHead>التصنيف</TableHead>
            <TableHead>الجواز والهوية</TableHead>
            <TableHead>الميلاد والزمرة</TableHead>
            <TableHead>التواصل</TableHead>
            <TableHead className="text-center">الإجراءات</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading && customers.length === 0 ? (
            Array.from({ length: 6 }, (_, i) => (
              <TableRow key={i}>
                <TableCell colSpan={6} className="px-6">
                  <Skeleton className="h-9 w-full" />
                </TableCell>
              </TableRow>
            ))
          ) : customers.length === 0 ? (
            <TableRow>
              <TableCell colSpan={6} className="py-12 text-center text-muted-foreground">
                لا يوجد عملاء مطابقون للبحث.
              </TableCell>
            </TableRow>
          ) : (
            customers.map((c) => {
              const corporate = c.type === "Corporate";
              const passport = passportState(c.passportExpiry);
              const whatsapp = whatsappUrl(c.whatsapp || c.phone);
              return (
                <TableRow key={c.id} className={cn(loading && "opacity-60")}>
                  <TableCell className="px-6">
                    <button type="button" onClick={() => onView(c)} className="text-start font-bold text-gray-900 hover:text-primary">
                      {c.name}
                    </button>
                    <p dir="ltr" className="mt-0.5 text-end font-mono text-[10px] tracking-wider text-gray-400 uppercase">
                      {c.nameLatin || "—"}
                    </p>
                  </TableCell>
                  <TableCell>
                    <CustomerTypeBadge type={c.type} />
                  </TableCell>
                  <TableCell className="text-xs">
                    {corporate ? (
                      <span className="text-gray-400">حساب شركة</span>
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
                            "text-[10px] font-bold",
                            passport === "expired" ? "text-red-700" : passport === "soon" ? "text-red-500" : "text-gray-500",
                          )}
                        >
                          ينتهي: <span dir="ltr">{c.passportExpiry || "—"}</span>
                          {passport === "expired" && " (منتهي)"}
                        </p>
                      </>
                    )}
                  </TableCell>
                  <TableCell className="text-xs">
                    {corporate ? (
                      <span className="text-gray-400">—</span>
                    ) : (
                      <>
                        <p dir="ltr" className="mb-0.5 text-end font-bold text-gray-900">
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
                  </TableCell>
                  <TableCell>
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
                      <span className="text-xs text-gray-400">بدون هاتف</span>
                    )}
                    {c.email && <p className="mt-1 max-w-[140px] truncate text-[10px] text-gray-400">{c.email}</p>}
                  </TableCell>
                  <TableCell>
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
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
    </div>
  );
}
