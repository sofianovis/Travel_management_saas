"use client";

import { Search, X } from "lucide-react";
import { useTranslations } from "use-intl";
import { FilterSelect } from "@/components/data/FilterSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ChoiceButtons } from "@/components/data/ChoiceButtons";
import type { BookingListParams } from "@/lib/api/queries";
import type { BookingDateField, BookingPaymentStatus, BookingPeriod, BookingStatus, BookingType } from "@/lib/api/types";
import { BOOKING_PAYMENT_STATUSES, BOOKING_STATUSES, BOOKING_TYPES } from "@/lib/api/values";
import { useOptions } from "@/lib/i18n/use-options";
import { TO_GIVE_BACK } from "./booking-utils";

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
  const t = useTranslations("bookings.filters");
  const common = useTranslations("common");
  const table = useTranslations("bookings.table");
  const options = useOptions();

  const types: Array<{ value: BookingType | ""; label: string }> = [{ value: "", label: common("all") }, ...options("bookingType", BOOKING_TYPES)];
  const dateFields: Array<{ value: BookingDateField; label: string }> = [
    { value: "travel", label: t("byTravel") },
    { value: "booked", label: t("byBooked") },
  ];
  const periods: Array<{ value: BookingPeriod; label: string }> = [
    { value: "today", label: t("today") },
    // A week looks ahead for travel dates and back for booking dates, like the API.
    { value: "week", label: params.dateField === "travel" ? t("nextWeek") : t("lastWeek") },
    { value: "month", label: t("month") },
  ];
  const filtered = !!(params.search || params.type || params.status || params.paymentStatus || params.toGiveBack || params.period);

  return (
    <div className="space-y-4 border-b border-gray-100 bg-muted/50 p-5">
      <div className="flex flex-col items-center justify-between gap-4 md:flex-row">
        <ChoiceButtons label={table("service")} options={types} value={params.type} onChange={(type) => onChange({ type })} />
        <div className="relative w-full md:w-96">
          <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={searchText}
            onChange={(e) => onSearchText(e.target.value)}
            placeholder={t("searchHint")}
            aria-label={t("search")}
            className="ps-9"
          />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <FilterSelect
          label={t("period")}
          allLabel={t("allDates")}
          value={params.period}
          options={periods}
          onChange={(value) => onChange({ period: value as BookingPeriod | "" })}
        />
        {params.period && (
          <FilterSelect
            label={t("dateField")}
            value={params.dateField}
            options={dateFields}
            onChange={(value) => onChange({ dateField: value as BookingDateField })}
          />
        )}
        <FilterSelect
          label={t("payment")}
          allLabel={t("allPayments")}
          value={params.toGiveBack ? TO_GIVE_BACK : params.paymentStatus}
          options={[...options("bookingPaymentStatus", BOOKING_PAYMENT_STATUSES), { value: TO_GIVE_BACK, label: t("toGiveBack") }]}
          onChange={(value) =>
            onChange(
              value === TO_GIVE_BACK
                ? { paymentStatus: "", toGiveBack: "yes" }
                : { paymentStatus: value as BookingPaymentStatus | "", toGiveBack: "" },
            )
          }
        />
        <FilterSelect
          label={t("status")}
          allLabel={t("allStatuses")}
          value={params.status}
          options={options("bookingStatus", BOOKING_STATUSES)}
          onChange={(value) => onChange({ status: value as BookingStatus | "" })}
        />
        {filtered && (
          <Button variant="ghost" size="sm" onClick={onClear}>
            <X aria-hidden /> {t("clear")}
          </Button>
        )}
      </div>
    </div>
  );
}
