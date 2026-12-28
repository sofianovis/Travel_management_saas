"use client";

import type { ReactNode } from "react";
import { useTranslations } from "use-intl";
import { X } from "lucide-react";
import { DateFilter } from "@/components/data/DateFilter";
import { ListFilters } from "@/components/data/ListFilters";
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
  children,
}: {
  params: FinanceListParams;
  searchText: string;
  onSearchText: (text: string) => void;
  /** Filters changed; the caller goes back to page 1. */
  onChange: (next: Partial<FinanceListParams>) => void;
  onClear: () => void;
  /** More for phones: sorting. */
  children?: ReactNode;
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

  const active = [params.status, params.method, params.from, params.to].filter(Boolean).length;

  return (
    <ListFilters
      active={active}
      search={<SearchInput value={searchText} onChange={onSearchText} label={t("filters.search")} placeholder={t("filters.searchHint")} />}
      choices={<ChoiceButtons label={t("filters.type")} options={types} value={params.type} onChange={(type) => onChange({ type })} />}
    >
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
      {children}
      {filtered && (
        <Button variant="ghost" size="sm" onClick={onClear} className="max-md:h-10">
          <X aria-hidden /> {t("filters.clear")}
        </Button>
      )}
    </ListFilters>
  );
}
