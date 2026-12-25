"use client";

import { useId, type ComponentProps, type ReactNode } from "react";
import { Controller, type Control, type FieldPath, type FieldValues } from "react-hook-form";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";

type AreaProps = Omit<ComponentProps<typeof Textarea>, "name" | "value" | "defaultValue" | "onChange" | "onBlur" | "id">;

export type TextAreaFieldProps<T extends FieldValues> = AreaProps & {
  control: Control<T>;
  name: FieldPath<T>;
  label: string;
  description?: ReactNode;
};

/** One labelled multi-line text bound to a react-hook-form field, with its validation message (see TextField). */
export function TextAreaField<T extends FieldValues>({ control, name, label, description, ...areaProps }: TextAreaFieldProps<T>) {
  const id = useId();
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={id}>{label}</FieldLabel>
          <Textarea {...areaProps} {...field} id={id} value={field.value ?? ""} aria-invalid={fieldState.invalid} />
          {description && <FieldDescription>{description}</FieldDescription>}
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  );
}
