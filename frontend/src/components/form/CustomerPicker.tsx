"use client";

import { useEffect, useId, useState, type KeyboardEvent } from "react";
import { UserCheck } from "lucide-react";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useCustomerSearch } from "@/lib/api/queries";
import type { Customer } from "@/lib/api/types";
import { cn } from "cn";
import { RequiredMark } from "./RequiredMark";

/**
 * A customer name with suggestions from the customer base. Typing searches
 * on the server; picking a suggestion links that customer, and a name that
 * is not picked stays free text. Keyboard: arrows, Enter, Escape (the
 * suggestions close first; see `onEscapeKeyDown` in the dialog using it).
 */
export function CustomerPicker({
  label,
  name,
  linked,
  error,
  onNameChange,
  onPick,
  onUnlink,
  hint,
  linkedHint,
  required,
}: {
  label: string;
  /** The text shown: a linked customer's name, or what was typed. */
  name: string;
  linked: boolean;
  error?: { message?: string };
  onNameChange: (name: string) => void;
  onPick: (customer: Customer) => void;
  /** Back to free text; the name stays. */
  onUnlink: () => void;
  /** Help under the search box, and under the linked customer. Worded for a booking by default. */
  hint?: string;
  linkedHint?: string;
  required?: boolean;
}) {
  const t = useTranslations("common");
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  // Searches 300 ms after typing stops.
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearch(linked ? "" : name.trim()), 300);
    return () => clearTimeout(timer);
  }, [name, linked]);
  const { data } = useCustomerSearch(search);

  const matches = open && !linked && search.length >= 2 ? (data?.items ?? []) : [];
  const expanded = matches.length > 0;

  const pick = (customer: Customer) => {
    onPick(customer);
    setOpen(false);
    setActive(-1);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!expanded) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (i + step + matches.length) % matches.length);
    } else if (e.key === "Enter" && active >= 0) {
      e.preventDefault(); // pick instead of submitting the form
      pick(matches[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  if (linked) {
    return (
      <Field>
        <FieldLabel>{label}</FieldLabel>
        <div className="flex h-10 items-center justify-between gap-2 rounded-lg border border-green-200 bg-green-50 ps-3 pe-1 text-sm text-green-800">
          <span className="flex min-w-0 items-center gap-2 font-bold">
            <UserCheck aria-hidden className="size-4 shrink-0" />
            <span className="truncate">{name}</span>
          </span>
          <Button type="button" variant="ghost" size="sm" onClick={onUnlink}>
            {t("change")}
          </Button>
        </div>
        <FieldDescription>{linkedHint ?? t("customerPicker.linked")}</FieldDescription>
      </Field>
    );
  }

  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>
        {label}
        {required && <RequiredMark />}
      </FieldLabel>
      <div className="relative">
        <Input
          id={id}
          // A phone typed with spaces would read backwards in Arabic.
          dir={name ? "auto" : undefined}
          value={name}
          onChange={(e) => {
            onNameChange(e.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => setOpen(true)}
          // Suggestions keep the focus here (see onMouseDown), so a blur is always "elsewhere".
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
          placeholder={t("customerPicker.placeholder")}
          autoComplete="off"
          maxLength={200}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-controls={`${id}-list`}
          aria-activedescendant={expanded && active >= 0 ? `${id}-${active}` : undefined}
          aria-invalid={!!error}
          aria-required={required}
        />
        <ul
          id={`${id}-list`}
          role="listbox"
          aria-label={t("customerPicker.matches")}
          hidden={!expanded}
          className="absolute inset-x-0 top-full z-20 mt-1 max-h-60 overflow-y-auto rounded-lg border bg-popover p-1 shadow-lg"
        >
          {matches.map((customer, i) => (
            <li
              key={customer.id}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(customer)}
              onMouseEnter={() => setActive(i)}
              className={cn("flex cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-2 text-sm", i === active && "bg-accent")}
            >
              <span className="truncate font-medium">{customer.name}</span>
              <span dir="ltr" className="shrink-0 font-mono text-sm text-muted-foreground">
                {customer.phone ?? "—"}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <FieldDescription>{hint ?? t("customerPicker.hint")}</FieldDescription>
      <FieldError errors={[error]} />
    </Field>
  );
}
