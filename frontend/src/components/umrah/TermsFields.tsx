"use client";

import { Controller, useFieldArray, useFormContext, useFormState, useWatch, type FieldPath } from "react-hook-form";
import { useEffect } from "react";
import { Plus, Trash2, Wand2 } from "lucide-react";
import { useTranslations } from "use-intl";
import { TextField } from "@/components/form/TextField";
import { Button } from "@/components/ui/button";
import { FieldLegend, FieldSet } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SHARE_UNITS } from "@/lib/api/values";
import { EXAMPLE_TERMS, MAX_DATED_STEPS, isBlank, type WithTerms } from "@/lib/forms/umrah-terms";
import { isolatedDay } from "@/lib/format";
import { balanceDate } from "@/lib/umrah/terms";

/**
 * The payment and cancellation terms, in the window of a programme and in the
 * agency's settings. Reads the form around it (FormProvider), which keeps
 * them under `umrahTerms`. `departure`: of the programme, to show the date.
 */
export function TermsFields({ departure = null }: { departure?: string | null }) {
  const t = useTranslations("umrahTerms");
  const { control, setValue, trigger } = useFormContext<WithTerms>();
  const { fields, append, remove } = useFieldArray({ control, name: "umrahTerms.steps" });
  const terms = useWatch({ control, name: "umrahTerms" });
  const { isSubmitted } = useFormState({ control });

  // Two steps with the same days: changing either settles both.
  const days = terms.steps.map((step) => step.days).join();
  useEffect(() => {
    if (isSubmitted) void trigger("umrahTerms.steps");
  }, [isSubmitted, trigger, days]);

  const typedDays = /^\d{1,3}$/.test(terms.balanceDays.trim()) ? Number(terms.balanceDays) : null;
  const due = balanceDate(typedDays, departure);

  return (
    <>
      <FieldSet>
        <FieldLegend>{t("form.payment")}</FieldLegend>
        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
          <ShareField name="umrahTerms.deposit" label={t("form.deposit")} description={t("form.depositHelp")} />
          <TextField
            control={control}
            name="umrahTerms.balanceDays"
            label={t("form.balanceDays")}
            inputMode="numeric"
            dir="ltr"
            autoComplete="off"
            description={due ? t("form.balanceDate", { date: isolatedDay(due) }) : t("form.balanceHelp")}
          />
          <TextField
            control={control}
            name="umrahTerms.payments"
            label={t("form.payments")}
            inputMode="numeric"
            dir="ltr"
            autoComplete="off"
            description={t("form.paymentsHelp")}
          />
        </div>
      </FieldSet>

      <FieldSet>
        <FieldLegend>{t("steps")}</FieldLegend>
        <p className="text-xs text-muted-foreground">{t("form.stepsHelp")}</p>
        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
          <ShareField name="umrahTerms.fromBooking" label={t("form.fromBooking")} description={t("form.fromBookingHelp")} />
        </div>
        {fields.map((field, index) => {
          const number = String(index + 1);
          return (
            <div
              key={field.id}
              role="group"
              aria-label={t("form.step", { number })}
              className="grid grid-cols-1 items-start gap-4 rounded-xl border bg-muted/30 p-4 md:grid-cols-[1fr_1fr_auto]"
            >
              <TextField
                control={control}
                name={`umrahTerms.steps.${index}.days`}
                required
                label={t("form.stepDays")}
                inputMode="numeric"
                dir="ltr"
                autoComplete="off"
              />
              <ShareField name={`umrahTerms.steps.${index}`} required label={t("form.stepKeeps")} />
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => remove(index)}
                aria-label={t("form.removeStep", { number })}
                title={t("form.removeStep", { number })}
                className="justify-self-end hover:bg-red-50 hover:text-red-600 md:mt-8"
              >
                <Trash2 aria-hidden />
              </Button>
            </div>
          );
        })}
        <div className="flex flex-wrap items-center gap-3">
          {fields.length < MAX_DATED_STEPS && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => append({ days: "", value: "", unit: terms.steps.at(-1)?.unit ?? "percent" })}
            >
              <Plus aria-hidden /> {t("form.addStep")}
            </Button>
          )}
          {isBlank(terms) && (
            <Button type="button" variant="outline" size="sm" onClick={() => setValue("umrahTerms", EXAMPLE_TERMS, { shouldDirty: true })}>
              <Wand2 aria-hidden /> {t("form.example")}
            </Button>
          )}
        </div>
      </FieldSet>
    </>
  );
}

type SharePath = "umrahTerms.deposit" | "umrahTerms.fromBooking" | `umrahTerms.steps.${number}`;

/** A percentage or an amount, with its unit beside it. */
function ShareField({ name, label, description, required }: { name: SharePath; label: string; description?: string; required?: boolean }) {
  const t = useTranslations("umrahTerms.form");
  const { control } = useFormContext<WithTerms>();
  return (
    <TextField
      control={control}
      name={`${name}.value` as FieldPath<WithTerms>}
      label={label}
      description={description}
      required={required}
      amount="share"
      addon={
        <Controller
          control={control}
          name={`${name}.unit` as `${SharePath}.unit`}
          render={({ field }) => (
            <Select name={field.name} value={field.value} onValueChange={field.onChange}>
              <SelectTrigger
                ref={field.ref}
                onBlur={field.onBlur}
                aria-label={`${label} (${t("unit")})`}
                className="w-20 shrink-0 bg-card data-[size=default]:h-10"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SHARE_UNITS.map((unit) => (
                  <SelectItem key={unit} value={unit}>
                    {t(`units.${unit}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      }
    />
  );
}
