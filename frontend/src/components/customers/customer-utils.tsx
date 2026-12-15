import { Briefcase, Crown, User } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { api } from "@/lib/api/client";
import type { Customer, CustomerType, Page } from "@/lib/api/types";
import type { CustomerListParams } from "@/lib/api/queries";
import { CUSTOMER_TYPE_LABELS } from "@/lib/labels";
import { cn } from "cn";

/** wa.me link for an Algerian number (0XXXXXXXXX becomes +213XXXXXXXXX). */
export function whatsappUrl(phone: string | null): string | null {
  const digits = phone?.replace(/[^\d+]/g, "");
  if (!digits) return null;
  return `https://wa.me/${digits.startsWith("0") ? `213${digits.slice(1)}` : digits.replace(/^\+/, "")}`;
}

const DAY = 86_400_000;
/** "expired" / "soon" (within 180 days) / null, for colouring the passport expiry. */
export function passportState(expiry: string | null, now = Date.now()): "expired" | "soon" | null {
  if (!expiry) return null;
  const days = (Date.parse(expiry) - now) / DAY;
  if (days < 0) return "expired";
  return days <= 180 ? "soon" : null;
}

const TYPE_STYLE: Record<CustomerType, { icon: typeof User; className: string }> = {
  Regular: { icon: User, className: "border-gray-200 bg-gray-50 text-gray-700" },
  VIP: { icon: Crown, className: "border-amber-200 bg-amber-50 text-amber-700" },
  Corporate: { icon: Briefcase, className: "border-blue-200 bg-blue-50 text-blue-700" },
};

/** The customer type as a coloured badge with its Arabic label. */
export function CustomerTypeBadge({ type, className }: { type: CustomerType; className?: string }) {
  const { icon: Icon, className: style } = TYPE_STYLE[type];
  return (
    <Badge variant="outline" className={cn("gap-1.5 font-bold", style, className)}>
      <Icon aria-hidden className="size-3.5" />
      {CUSTOMER_TYPE_LABELS[type]}
    </Badge>
  );
}

const CSV_COLUMNS: Array<[string, (c: Customer) => string | null]> = [
  ["الاسم بالعربية", (c) => c.firstName ?? c.name],
  ["اللقب بالعربية", (c) => c.lastName],
  ["الاسم باللاتينية", (c) => c.firstNameLatin ?? c.nameLatin],
  ["اللقب باللاتينية", (c) => c.lastNameLatin],
  ["التصنيف", (c) => CUSTOMER_TYPE_LABELS[c.type]],
  ["رقم الجواز", (c) => c.passport],
  ["انتهاء الجواز", (c) => c.passportExpiry],
  ["الهوية الوطنية NIN", (c) => c.nin],
  ["الهاتف", (c) => c.phone],
  ["البريد الإلكتروني", (c) => c.email],
  ["الميلاد", (c) => c.dateOfBirth],
  ["الجنسية", (c) => c.nationality],
  ["الزمرة الدموية", (c) => c.bloodType],
  ["ملاحظات طبية", (c) => c.healthIssues],
];

const csvCell = (value: string | null) => `"${(value ?? "").replace(/"/g, '""')}"`;

/**
 * Downloads the customers matching the current search and type as CSV
 * (opens in Excel; the BOM keeps Arabic readable). Fetches every page,
 * 100 rows at a time.
 */
export async function exportCustomersCsv(filters: Omit<CustomerListParams, "page">): Promise<number> {
  const rows: Customer[] = [];
  for (let page = 1; ; page++) {
    const result = await api.get<Page<Customer>>("/customers", {
      query: { page, pageSize: 100, search: filters.search, type: filters.type },
    });
    rows.push(...result.items);
    if (rows.length >= result.total || result.items.length === 0) break;
  }
  const lines = [
    CSV_COLUMNS.map(([header]) => csvCell(header)).join(","),
    ...rows.map((c) => CSV_COLUMNS.map(([, read]) => csvCell(read(c))).join(",")),
  ];
  const blob = new Blob(["﻿" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `customers_${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
  return rows.length;
}
