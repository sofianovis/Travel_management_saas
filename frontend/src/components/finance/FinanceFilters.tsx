"use client";

import { Search, X } from "lucide-react";
import { FilterSelect } from "@/components/data/FilterSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { FinanceListParams } from "@/lib/api/queries";
import type { PaymentMethod, TransactionStatus, TransactionType } from "@/lib/api/types";
import { PAYMENT_METHOD_OPTIONS, TRANSACTION_STATUS_OPTIONS } from "@/lib/labels";

/** Radix values cannot be "", so "no filter" travels as this. */
const ALL = "all";

/** Type tabs, search box, status, method and dates above the ledger. */
export function FinanceFilters({
  params,
  searchText,
  onSearchText,
  onChange,
  onClear,
}: {
  params: FinanceListParams;
  searchText: string;
  onSearchText: (text: string) => void;
  /** Filters changed; the caller goes back to page 1. */
  onChange: (next: Partial<FinanceListParams>) => void;
  onClear: () => void;
}) {
  const filtered = !!(params.search || params.type || params.status || params.method || params.from || params.to);

  return (
    <div className="space-y-4 border-b border-gray-100 bg-muted/50 p-5">
      <div className="flex flex-col items-center justify-between gap-4 md:flex-row">
        <Tabs value={params.type || ALL} onValueChange={(value) => onChange({ type: value === ALL ? "" : (value as TransactionType) })}>
          <TabsList>
            <TabsTrigger value={ALL}>الكل</TabsTrigger>
            <TabsTrigger value="income">المقبوضات</TabsTrigger>
            <TabsTrigger value="expense">المدفوعات</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="relative w-full md:w-96">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={searchText}
            onChange={(e) => onSearchText(e.target.value)}
            placeholder="رقم السند، العميل، المورد، المرجع، البيان..."
            aria-label="البحث في الحركات المالية"
            className="pr-9"
          />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <FilterSelect
          label="الحالة"
          allLabel="كل الحالات"
          value={params.status}
          options={TRANSACTION_STATUS_OPTIONS}
          onChange={(value) => onChange({ status: value as TransactionStatus | "" })}
        />
        <FilterSelect
          label="طريقة الدفع"
          allLabel="كل طرق الدفع"
          value={params.method}
          options={PAYMENT_METHOD_OPTIONS}
          onChange={(value) => onChange({ method: value as PaymentMethod | "" })}
        />
        <DateFilter label="من" value={params.from} onChange={(from) => onChange({ from })} />
        <DateFilter label="إلى" value={params.to} onChange={(to) => onChange({ to })} />
        {filtered && (
          <Button variant="ghost" size="sm" onClick={onClear}>
            <X aria-hidden /> مسح التصفية
          </Button>
        )}
      </div>
    </div>
  );
}

function DateFilter({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm text-muted-foreground">
      {label}
      <Input type="date" value={value} onChange={(e) => onChange(e.target.value)} className="h-8 w-36 bg-card" />
    </label>
  );
}
