"use client";

import { useWatch, type Control } from "react-hook-form";
import { useTranslations } from "use-intl";
import { SelectField } from "@/components/form/SelectField";
import { TextField } from "@/components/form/TextField";
import { FieldDescription, FieldGroup, FieldLegend, FieldSet } from "@/components/ui/field";
import { BLOOD_TYPES, MENINGITIS_TYPES } from "@/lib/api/values";
import type { CustomerFormValues } from "@/lib/forms/customer";
import { businessToday, isolatedDay } from "@/lib/format";
import { isUsableDay } from "@/lib/forms/typed";
import { useOptions } from "@/lib/i18n/use-options";
import { vaccineEnd } from "@/lib/umrah/papers";

/** Written the same in every language. */
const BLOOD_TYPE_OPTIONS = BLOOD_TYPES.map((value) => ({ value, label: value }));

const UPPER = (value: string) => value.toUpperCase();

/** This panel's fields, to open it when one of them is refused. */
export const PILGRIM_FIELDS: ReadonlySet<string> = new Set<keyof CustomerFormValues>([
  "fatherName",
  "fatherNameLatin",
  "grandfatherName",
  "grandfatherNameLatin",
  "profession",
  "contactName",
  "contactPhone",
  "meningitisDate",
  "meningitisType",
  "mahramName",
  "mahramRelation",
  "bloodType",
  "healthIssues",
]);

/** What an Umrah file asks for besides the passport (phase 2, piece 4): the "pilgrim file" tab of the customer form. All optional. */
export function PilgrimPanel({ control }: { control: Control<CustomerFormValues> }) {
  const t = useTranslations("customers.form");
  const options = useOptions();
  const gender = useWatch({ control, name: "gender" });
  const vaccineDate = useWatch({ control, name: "meningitisDate" });
  const vaccineType = useWatch({ control, name: "meningitisType" });

  return (
    <FieldGroup>
      <p className="text-xs text-muted-foreground">{t("pilgrimIntro")}</p>
      <FieldSet>
        <FieldLegend>{t("filiation")}</FieldLegend>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <TextField control={control} name="fatherName" label={t("fatherName")} />
          <TextField control={control} name="fatherNameLatin" label={t("fatherNameLatin")} dir="ltr" normalize={UPPER} />
          <TextField control={control} name="grandfatherName" label={t("grandfatherName")} />
          <TextField control={control} name="grandfatherNameLatin" label={t("grandfatherNameLatin")} dir="ltr" normalize={UPPER} />
          <TextField control={control} name="profession" label={t("profession")} />
        </div>
      </FieldSet>

      <FieldSet>
        <FieldLegend>{t("relative")}</FieldLegend>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <TextField control={control} name="contactName" label={t("contactName")} autoComplete="off" />
          <TextField control={control} name="contactPhone" label={t("contactPhone")} type="tel" dir="ltr" placeholder="055..." autoComplete="off" />
        </div>
      </FieldSet>

      <FieldSet>
        <FieldLegend>{t("vaccine")}</FieldLegend>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <TextField
            control={control}
            name="meningitisDate"
            label={t("meningitisDate")}
            type="date"
            max={businessToday()}
            description={isUsableDay(vaccineDate) ? t("vaccineEnd", { date: isolatedDay(vaccineEnd(vaccineDate, vaccineType)) }) : undefined}
          />
          <SelectField
            control={control}
            name="meningitisType"
            label={t("meningitisType")}
            options={options("meningitisType", MENINGITIS_TYPES)}
            emptyLabel={t("vaccineUnknown")}
          />
        </div>
        <FieldDescription>{t("vaccineRule")}</FieldDescription>
      </FieldSet>

      <FieldSet>
        <FieldLegend>{t("health")}</FieldLegend>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {gender === "female" && (
            <>
              <TextField control={control} name="mahramName" label={t("mahram")} placeholder={t("mahramHint")} description={t("mahramTrip")} />
              <TextField control={control} name="mahramRelation" label={t("mahramRelation")} placeholder={t("mahramRelationHint")} />
            </>
          )}
          <SelectField control={control} name="bloodType" label={t("blood")} options={BLOOD_TYPE_OPTIONS} emptyLabel={t("bloodUnknown")} />
          <TextField
            control={control}
            name="healthIssues"
            label={t("healthIssues")}
            placeholder={t("healthIssuesHint")}
            className={gender === "female" ? "md:col-span-3" : "md:col-span-2"}
          />
        </div>
      </FieldSet>
    </FieldGroup>
  );
}
