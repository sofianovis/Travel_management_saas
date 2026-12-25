"use client";

import { useTranslations } from "use-intl";
import { Search, X } from "lucide-react";
import { DateFilter } from "@/components/data/DateFilter";
import { FilterSelect } from "@/components/data/FilterSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ChoiceButtons } from "@/components/data/ChoiceButtons";
import type { FinanceListParams } from "@/lib/api/queries";
import type { PaymentMethod, TransactionStatus, TransactionType } from "@/lib/api/types";
import { PAYMENT_METHODS, TRANSACTION_STATUSES } from "@/lib/api/values";
import { useOptions } from "@/lib/i18n/use-options";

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
  const t = useTranslations("finance");
  const common = useTranslations("common");
  const payments = useTranslations("payments");
  const options = useOptions();
  const types: Array<{ value: TransactionType | ""; label: string }> = [
    { value: "", label: common("all") },
    { value: "income", label: t("income") },
    { value: "expense", label: t("expense") },
  ];
  const filtered = !!(params.search || params.type || params.status || params.method || params.from || params.to);

  return (
    <div className="space-y-4 border-b border-gray-100 bg-muted/50 p-5">
      <div className="flex flex-col items-center justify-between gap-4 md:flex-row">
        <ChoiceButtons label={t("filters.type")} options={types} value={params.type} onChange={(type) => onChange({ type })} />
        <div className="relative w-full md:w-96">
          <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={searchText}
            onChange={(e) => onSearchText(e.target.value)}
            placeholder={t("filters.searchHint")}
            aria-label={t("filters.search")}
            className="ps-9"
          />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <FilterSelect
          label={t("filters.status")}
          allLabel={t("filters.allStatuses")}
          value={params.status}
          options={options("transactionStatus", TRANSACTION_STATUSES)}
          onChange={(value) => onChange({ status: value as TransactionStatus | "" })}
        />
        <FilterSelect
          label={payments("method")}
          allLabel={t("filters.allMethods")}
          value={params.method}
          options={options("paymentMethod", PAYMENT_METHODS)}
          onChange={(value) => onChange({ method: value as PaymentMethod | "" })}
        />
        <DateFilter label={t("filters.from")} value={params.from} onChange={(from) => onChange({ from })} />
        <DateFilter label={t("filters.to")} value={params.to} onChange={(to) => onChange({ to })} />
        {filtered && (
          <Button variant="ghost" size="sm" onClick={onClear}>
            <X aria-hidden /> {t("filters.clear")}
          </Button>
        )}
      </div>
    </div>
  );
}
