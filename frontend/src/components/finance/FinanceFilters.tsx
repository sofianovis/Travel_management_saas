"use client";

import { useTranslations } from "use-intl";
import { X } from "lucide-react";
import { DateFilter } from "@/components/data/DateFilter";
import { FilterSelect } from "@/components/data/FilterSelect";
import { Button } from "@/components/ui/button";
import { ChoiceButtons } from "@/components/data/ChoiceButtons";
import { SearchInput } from "@/components/form/SearchInput";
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
      <div className="flex flex-wrap items-center justify-between gap-4">
        <ChoiceButtons label={t("filters.type")} options={types} value={params.type} onChange={(type) => onChange({ type })} />
        <SearchInput
          value={searchText}
          onChange={onSearchText}
          label={t("filters.search")}
          placeholder={t("filters.searchHint")}
          className="min-w-60 flex-1 sm:max-w-96"
        />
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
