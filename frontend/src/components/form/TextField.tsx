"use client";

import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { Controller, type Control, type FieldPath, type FieldValues } from "react-hook-form";
import { Eye, EyeOff, type LucideIcon } from "lucide-react";
import { Direction } from "radix-ui";
import { useTranslations } from "use-intl";
import { cn } from "cn";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { westernDigits } from "@/lib/forms/typed";
import { AmountInput, AmountRead } from "./AmountInput";
import { DateInput, DateRead } from "./DateInput";
import { RequiredMark } from "./RequiredMark";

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
  /**
   * Money: typed as people write it, and repeated under the field in figures
   * and in words ("figures": in figures only, where fields stand close together).
   * "share": a number read the same way, but which may be a percentage.
   */
  amount?: "words" | "figures" | "share";
  /** Marks the label. The form's schema does the checking. */
  required?: boolean;
};

/**
 * One labelled text input bound to a react-hook-form field, with its
 * validation message underneath. The label, input and message are linked
 * for screen readers (htmlFor, aria-invalid, role="alert").
 *
 * `type="date"` repeats the date in words under the field.
 * `type="password"` has a button that shows what is typed.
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
  amount,
  required,
  className,
  ...inputProps
}: TextFieldProps<T>) {
  const id = useId();
  const t = useTranslations("common.password");
  const direction = Direction.useDirection();
  const isPassword = inputProps.type === "password";
  const [shown, setShown] = useState(false);
  const isDate = inputProps.type === "date";
  // An Arabic keyboard also types numbers.
  const isNumber = inputProps.type === "tel" || inputProps.inputMode === "numeric";
  const read = (text: string) => {
    const typed = isNumber ? westernDigits(text) : text;
    return normalize ? normalize(typed) : typed;
  };

  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => {
        const value: string = field.value ?? "";
        const input = {
          ...inputProps,
          ...(isPassword && shown && { type: "text", autoCapitalize: "none", spellCheck: false }),
          id,
          name: field.name,
          ref: field.ref,
          value,
          onBlur: field.onBlur,
          "aria-invalid": fieldState.invalid,
          "aria-required": required,
          className: cn(Icon && (direction === "rtl" ? "pr-10" : "pl-10"), isPassword && (direction === "rtl" ? "pl-11" : "pr-11")),
        };
        return (
          <Field data-invalid={fieldState.invalid} className={className}>
            <FieldLabel htmlFor={id} className={hideLabel ? "sr-only" : undefined}>
              {label}
              {required && <RequiredMark />}
            </FieldLabel>
            {/* With an addon, the row follows the input's direction, so an
              address reads "agency-name .elnouzalaa.com" left to right. */}
            <div className="flex items-stretch gap-2" dir={addon ? inputProps.dir : undefined}>
              <div className="relative flex-1">
                {Icon && (
                  <Icon aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground" />
                )}
                {amount ? (
                  <AmountInput {...input} onChange={field.onChange} />
                ) : isDate ? (
                  <DateInput {...input} onChange={field.onChange} />
                ) : (
                  <Input {...input} onChange={(event) => field.onChange(read(event.target.value))} />
                )}
                {isPassword && (
                  <button
                    type="button"
                    onClick={() => setShown(!shown)}
                    aria-label={shown ? t("hide") : t("show")}
                    title={shown ? t("hide") : t("show")}
                    aria-controls={id}
                    className="absolute end-0.5 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground outline-none hover:text-gray-900 focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {shown ? <EyeOff aria-hidden className="size-[18px]" /> : <Eye aria-hidden className="size-[18px]" />}
                  </button>
                )}
              </div>
              {addon}
            </div>
            {!fieldState.invalid && amount && amount !== "share" && <AmountRead value={value} words={amount === "words"} />}
            {!fieldState.invalid && isDate && <DateRead value={value} />}
            {description && <FieldDescription>{description}</FieldDescription>}
            <FieldError errors={[fieldState.error]} />
          </Field>
        );
      }}
    />
  );
}
