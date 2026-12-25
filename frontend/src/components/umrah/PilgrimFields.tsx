import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "cn";

/*
 * What is edited in place on the lists of pilgrims: a choice saved at once,
 * and a small field saved when left.
 */

export function Choice({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <Select value={value} onValueChange={(next) => next !== value && onChange(next)}>
      <SelectTrigger size="sm" aria-label={label} className={className}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** A small field saved when left or on Enter; Escape gives the stored value back. */
export function Cell({
  label,
  value,
  onSave,
  check,
  className,
  ...inputProps
}: {
  label: string;
  value: string | null;
  /** Resolves to false when refused. */
  onSave: (value: string) => Promise<boolean>;
  /** Message when the text cannot be saved. */
  check?: (text: string) => string | undefined;
  className?: string;
  placeholder?: string;
  maxLength?: number;
  inputMode?: "decimal";
  type?: "date";
  /** The last day that can be chosen. */
  max?: string;
  disabled?: boolean;
}) {
  const stored = value ?? "";
  // What is being typed; null shows the stored value, so a saved change or a refetch appears by itself.
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const error = draft === null ? undefined : check?.(draft);

  const commit = async () => {
    const text = draft?.trim();
    if (text === undefined || saving) return;
    if (text !== stored && !error) {
      setSaving(true);
      await onSave(text);
      setSaving(false);
    }
    setDraft(null);
  };

  return (
    <Input
      {...inputProps}
      dir="ltr"
      aria-label={label}
      aria-invalid={!!error}
      title={error}
      autoComplete="off"
      value={draft ?? stored}
      readOnly={saving}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => void commit()}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") setDraft(null);
      }}
      className={cn("h-8 bg-card px-2 text-center text-xs", saving && "opacity-60", className)}
    />
  );
}
