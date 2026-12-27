"use client";

import { Controller, useWatch, type UseFormReturn } from "react-hook-form";
import { useTranslations } from "use-intl";
import { TextField } from "@/components/form/TextField";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { CustomerFormValues } from "@/lib/forms/customer";
import { sameValue } from "@/lib/forms/passport";
import { isUsableDay } from "@/lib/forms/typed";

/**
 * Marks a passport being renewed, with the day the new one is expected.
 * `saved`: the number the customer had when the mark was saved, null without
 * one. Once another number is typed, staff are asked whether the new passport
 * arrived: correcting a digit must not remove the mark by itself.
 */
export function PassportRenewal({ form, saved }: { form: UseFormReturn<CustomerFormValues>; saved: string | null }) {
  const t = useTranslations("customers.form");
  const { control } = form;
  const renewing = useWatch({ control, name: "passportRenewing" });
  const passport = useWatch({ control, name: "passport" });
  const changed = renewing && saved !== null && passport.trim() !== "" && !sameValue(passport, saved);

  const arrived = () => {
    form.setValue("passportRenewing", false, { shouldDirty: true });
    form.setValue("passportExpected", "", { shouldDirty: true });
  };

  return (
    <div className="space-y-3">
      <Controller
        control={control}
        name="passportRenewing"
        render={({ field }) => (
          <label className="flex w-fit cursor-pointer items-center gap-2 text-sm">
            <Checkbox
              ref={field.ref}
              checked={field.value}
              onBlur={field.onBlur}
              onCheckedChange={(checked) => {
                field.onChange(checked === true);
                // Its field goes away: a date left half typed or wrong there would refuse the save.
                if (!isUsableDay(form.getValues("passportExpected"))) form.setValue("passportExpected", "", { shouldDirty: true });
              }}
            />
            {t("renewing")}
          </label>
        )}
      />
      {renewing && <TextField control={control} name="passportExpected" label={t("passportExpected")} type="date" className="md:max-w-64" />}
      {changed && (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <p>{t("numberChanged")}</p>
          <Button type="button" variant="outline" size="sm" onClick={arrived}>
            {t("arrived")}
          </Button>
        </div>
      )}
    </div>
  );
}
