"use client";

import { Input } from "@/components/ui/input";

/** A date above a table, e.g. the start or the end of a period. "" means no limit. */
export function DateFilter({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm text-muted-foreground">
      {label}
      <Input type="date" value={value} onChange={(e) => onChange(e.target.value)} className="h-8 w-36 bg-card" />
    </label>
  );
}
