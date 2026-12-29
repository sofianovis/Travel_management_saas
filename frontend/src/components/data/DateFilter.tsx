"use client";

import { DateInput } from "@/components/form/DateInput";
import { isUsableDay } from "@/lib/forms/typed";

/** A date above a table, e.g. the start or the end of a period. "" means no limit. */
export function DateFilter({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm text-muted-foreground">
      {label}
      <DateInput
        value={value}
        // Half a date is no limit: the list stays as it was.
        onChange={(day) => (day === "" || isUsableDay(day)) && onChange(day)}
        className="h-8 w-36 bg-card"
      />
    </label>
  );
}
