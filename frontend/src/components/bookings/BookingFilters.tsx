"use client";

import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { BookingListParams } from "@/lib/api/queries";
import type { BookingDateField, BookingPaymentStatus, BookingPeriod, BookingStatus, BookingType } from "@/lib/api/types";
import { BOOKING_PAYMENT_STATUS_OPTIONS, BOOKING_STATUS_OPTIONS, BOOKING_TYPE_OPTIONS } from "@/lib/labels";

/** Radix values cannot be "", so "no filter" travels as this. */
const ALL = "all";

const DATE_FIELD_OPTIONS: Array<{ value: BookingDateField; label: string }> = [
  { value: "travel", label: "حسب تاريخ السفر" },
  { value: "booked", label: "حسب تاريخ التسجيل" },
];

/** A week looks ahead for travel dates and back for booking dates, like the API. */
const periodOptions = (dateField: BookingDateField): Array<{ value: BookingPeriod; label: string }> => [
  { value: "today", label: "اليوم" },
  { value: "week", label: dateField === "travel" ? "الأيام السبعة القادمة" : "آخر سبعة أيام" },
  { value: "month", label: "هذا الشهر" },
];

/** Service tabs, search box and the filter dropdowns above the bookings table. */
export function BookingFilters({
  params,
  searchText,
  onSearchText,
  onChange,
  onClear,
}: {
  params: BookingListParams;
  searchText: string;
  onSearchText: (text: string) => void;
  /** Filters changed; the caller goes back to page 1. */
  onChange: (next: Partial<BookingListParams>) => void;
  onClear: () => void;
}) {
  const filtered = !!(params.search || params.type || params.status || params.paymentStatus || params.period);

  return (
    <div className="space-y-4 border-b border-gray-100 bg-muted/50 p-5">
      <div className="flex flex-col items-center justify-between gap-4 md:flex-row">
        <Tabs value={params.type || ALL} onValueChange={(value) => onChange({ type: value === ALL ? "" : (value as BookingType) })}>
          <TabsList>
            <TabsTrigger value={ALL}>الكل</TabsTrigger>
            {BOOKING_TYPE_OPTIONS.map((option) => (
              <TabsTrigger key={option.value} value={option.value}>
                {option.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="relative w-full md:w-96">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={searchText}
            onChange={(e) => onSearchText(e.target.value)}
            placeholder="رقم الحجز، العميل، الهاتف، PNR، الوجهة..."
            aria-label="البحث في الحجوزات"
            className="pr-9"
          />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Filter
          label="الفترة"
          allLabel="كل التواريخ"
          value={params.period}
          options={periodOptions(params.dateField)}
          onChange={(value) => onChange({ period: value as BookingPeriod | "" })}
        />
        {params.period && (
          <Filter
            label="التاريخ المعتمد للفترة"
            value={params.dateField}
            options={DATE_FIELD_OPTIONS}
            onChange={(value) => onChange({ dateField: value as BookingDateField })}
          />
        )}
        <Filter
          label="حالة الدفع"
          allLabel="كل حالات الدفع"
          value={params.paymentStatus}
          options={BOOKING_PAYMENT_STATUS_OPTIONS}
          onChange={(value) => onChange({ paymentStatus: value as BookingPaymentStatus | "" })}
        />
        <Filter
          label="حالة الحجز"
          allLabel="كل الحالات"
          value={params.status}
          options={BOOKING_STATUS_OPTIONS}
          onChange={(value) => onChange({ status: value as BookingStatus | "" })}
        />
        {filtered && (
          <Button variant="ghost" size="sm" onClick={onClear}>
            <X aria-hidden /> مسح التصفية
          </Button>
        )}
      </div>
    </div>
  );
}

function Filter({
  label,
  allLabel,
  value,
  options,
  onChange,
}: {
  label: string;
  /** Label of the "no filter" choice; left out when a value is always set. */
  allLabel?: string;
  value: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  onChange: (value: string) => void;
}) {
  return (
    <Select value={value || ALL} onValueChange={(next) => onChange(next === ALL ? "" : next)}>
      <SelectTrigger aria-label={label} className="min-w-36 bg-card">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {allLabel && <SelectItem value={ALL}>{allLabel}</SelectItem>}
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
