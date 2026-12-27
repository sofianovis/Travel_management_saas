"use client";

import { useId, type ReactNode } from "react";
import { Controller, type Control, type FieldPath, type FieldValues } from "react-hook-form";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RequiredMark } from "./RequiredMark";

/** Radix selects cannot hold "", so "no value" travels as this and maps back to "". */
const NONE = "__none__";

export type SelectFieldProps<T extends FieldValues> = {
  control: Control<T>;
  name: FieldPath<T>;
  label: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  /** Adds a first option that stores "" (e.g. "غير محدد"). */
  emptyLabel?: string;
  placeholder?: string;
  description?: ReactNode;
  className?: string;
  /** Marks the label. The form's schema does the checking. */
  required?: boolean;
  /** Called once the form holds the new value, for fields that follow this one. */
  onChange?: (value: string) => void;
};

/** One labelled select bound to a react-hook-form field, with its validation message. */
export function SelectField<T extends FieldValues>({
  control,
  name,
  label,
  options,
  emptyLabel,
  placeholder,
  description,
  className,
  required,
  onChange,
}: SelectFieldProps<T>) {
  const id = useId();

  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid} className={className}>
          <FieldLabel htmlFor={id}>
            {label}
            {required && <RequiredMark />}
          </FieldLabel>
          <Select
            name={field.name}
            value={field.value === "" ? (emptyLabel ? NONE : "") : field.value}
            onValueChange={(chosen) => {
              const value = chosen === NONE ? "" : chosen;
              field.onChange(value);
              onChange?.(value);
            }}
          >
            <SelectTrigger
              id={id}
              ref={field.ref}
              onBlur={field.onBlur}
              aria-invalid={fieldState.invalid}
              aria-required={required}
              // A long choice takes two lines rather than being cut.
              className="w-full bg-card text-start whitespace-normal data-[size=default]:h-auto data-[size=default]:min-h-10 *:data-[slot=select-value]:line-clamp-2"
            >
              <SelectValue placeholder={placeholder} />
            </SelectTrigger>
            <SelectContent>
              {emptyLabel && <SelectItem value={NONE}>{emptyLabel}</SelectItem>}
              {options.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {description && <FieldDescription>{description}</FieldDescription>}
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  );
}
