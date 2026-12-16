"use client";

import { useId, type ComponentProps, type ReactNode } from "react";
import { Controller, type Control, type FieldPath, type FieldValues } from "react-hook-form";
import type { LucideIcon } from "lucide-react";
import { Direction } from "radix-ui";
import { cn } from "cn";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

type InputProps = Omit<ComponentProps<typeof Input>, "name" | "value" | "defaultValue" | "onChange" | "onBlur" | "id">;

export type TextFieldProps<T extends FieldValues> = InputProps & {
  control: Control<T>;
  name: FieldPath<T>;
  label: string;
  /** Icon drawn inside the input, where the page's lines start. */
  icon?: LucideIcon;
  description?: ReactNode;
  /** Rewrites the typed value before it reaches the form (e.g. lowercase). */
  normalize?: (value: string) => string;
  /** Content drawn next to the input in the same row (e.g. a domain suffix). */
  addon?: ReactNode;
  /** Keeps the label for screen readers only (rows of a list, whose meaning is clear on screen). */
  hideLabel?: boolean;
};

/**
 * One labelled text input bound to a react-hook-form field, with its
 * validation message underneath. The label, input and message are linked
 * for screen readers (htmlFor, aria-invalid, role="alert").
 *
 * The icon sits where the page's lines start (right in Arabic, left in
 * French), also for inputs whose own text runs left to right (email, password).
 */
export function TextField<T extends FieldValues>({
  control,
  name,
  label,
  icon: Icon,
  description,
  normalize,
  addon,
  hideLabel = false,
  className,
  ...inputProps
}: TextFieldProps<T>) {
  const id = useId();
  const direction = Direction.useDirection();

  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid} className={className}>
          <FieldLabel htmlFor={id} className={hideLabel ? "sr-only" : undefined}>
            {label}
          </FieldLabel>
          {/* With an addon, the row follows the input's direction, so an
              address reads "agency-name .elnouzalaa.com" left to right. */}
          <div className="flex items-stretch gap-2" dir={addon ? inputProps.dir : undefined}>
            <div className="relative flex-1">
              {Icon && (
                <Icon aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground" />
              )}
              <Input
                {...inputProps}
                id={id}
                name={field.name}
                ref={field.ref}
                value={field.value ?? ""}
                onBlur={field.onBlur}
                onChange={(event) => field.onChange(normalize ? normalize(event.target.value) : event.target.value)}
                aria-invalid={fieldState.invalid}
                className={cn(Icon && (direction === "rtl" ? "pr-10" : "pl-10"))}
              />
            </div>
            {addon}
          </div>
          {description && <FieldDescription>{description}</FieldDescription>}
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  );
}
