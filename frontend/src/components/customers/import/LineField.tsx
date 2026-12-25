"use client";

import { useId, type ReactNode } from "react";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BLOOD_TYPES, GENDERS } from "@/lib/api/values";
import { isolated } from "@/lib/format";
import { useOptions } from "@/lib/i18n/use-options";
import { DATE_FIELDS, PHONE_FIELDS, type ImportField } from "@/lib/import/fields";
import { withoutProblem } from "@/lib/import/lines";
import { edited, type DraftLine } from "@/lib/import/review";

/** The customer form's own words. */
const FORM_LABEL = {
  firstName: "firstName",
  lastName: "lastName",
  firstNameLatin: "firstNameLatin",
  lastNameLatin: "lastNameLatin",
  passport: "passport",
  passportIssue: "passportIssue",
  passportExpiry: "passportExpiry",
  dateOfBirth: "birthDate",
  placeOfBirth: "birthPlace",
  gender: "gender",
  nationality: "nationality",
  nin: "nin",
  phone: "phone",
  whatsapp: "whatsapp",
  email: "email",
  address: "address",
  commune: "commune",
  wilaya: "wilaya",
  fatherName: "fatherName",
  fatherNameLatin: "fatherNameLatin",
  grandfatherName: "grandfatherName",
  grandfatherNameLatin: "grandfatherNameLatin",
  profession: "profession",
  contactName: "contactName",
  contactPhone: "contactPhone",
  meningitisDate: "meningitisDate",
  bloodType: "blood",
  healthIssues: "healthIssues",
  notes: "notes",
} as const satisfies Record<Exclude<ImportField, "name" | "nameLatin">, string>;

/** The name of each field on screen. */
export function useFieldLabel() {
  const form = useTranslations("customers.form");
  const own = useTranslations("imports.fields");
  return (field: ImportField) => (field === "name" || field === "nameLatin" ? own(field) : form(FORM_LABEL[field]));
}

/** Written left to right in both languages. */
const LTR: readonly ImportField[] = [
  "nameLatin",
  "firstNameLatin",
  "lastNameLatin",
  "fatherNameLatin",
  "grandfatherNameLatin",
  "passport",
  "nin",
  "email",
  ...PHONE_FIELDS,
];
const isPhone = (field: ImportField) => (PHONE_FIELDS as readonly ImportField[]).includes(field);

/** Radix selects cannot hold "". */
const NONE = "none";

/**
 * One value of a line, to correct in place: what was wrong in the file is
 * written under it, with the ways out. `change` receives the edit to apply.
 */
export function LineField<L extends DraftLine>({
  line,
  field,
  change,
  badge,
  hint,
  missing,
}: {
  line: L;
  field: ImportField;
  change: (edit: (line: L) => L) => void;
  /** Beside the label (how sure the reading is). */
  badge?: ReactNode;
  hint?: ReactNode;
  /** Shown while the field is empty and the line needs it. */
  missing?: string;
}) {
  const t = useTranslations("imports");
  const options = useOptions();
  const id = useId();
  const label = useFieldLabel()(field);
  const value = line.values[field];
  const problem = line.problems[field];
  const isMissing = missing !== undefined && value.trim() === "" && !problem;
  const invalid = problem !== undefined || isMissing;
  const set = (next: string) => change((old) => edited(old, field, next));
  const described = { id, "aria-invalid": invalid, "aria-describedby": invalid || hint ? `${id}-note` : undefined };

  return (
    <Field data-invalid={invalid}>
      <div className="flex items-center justify-between gap-2">
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        {badge}
      </div>
      {field === "gender" || field === "bloodType" ? (
        <Select value={value || NONE} onValueChange={(next) => set(next === NONE ? "" : next)}>
          <SelectTrigger {...described} className="w-full bg-card data-[size=default]:h-10">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>—</SelectItem>
            {(field === "gender" ? options("gender", GENDERS) : BLOOD_TYPES.map((type) => ({ value: type, label: type }))).map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <Input
          {...described}
          type={DATE_FIELDS.includes(field) ? "date" : "text"}
          dir={DATE_FIELDS.includes(field) ? undefined : LTR.includes(field) ? "ltr" : "auto"}
          inputMode={isPhone(field) ? "tel" : undefined}
          autoComplete="off"
          value={value}
          onChange={(e) => set(e.target.value)}
        />
      )}
      {(invalid || hint) && (
        <div id={`${id}-note`} className="space-y-1 text-xs">
          {problem && <p className="text-destructive">{t(`problems.${problem.kind}`, { raw: isolated(problem.raw) })}</p>}
          {isMissing && <p className="text-destructive">{missing}</p>}
          {hint && <p className="text-amber-900">{hint}</p>}
        </div>
      )}
      {problem && (
        <div className="flex flex-wrap gap-2">
          {problem.kind === "zerosLost" && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label={t("keepField", { field: label })}
              onClick={() => change((old) => withoutProblem(old, field))}
            >
              {t("keep")}
            </Button>
          )}
          <Button type="button" variant="outline" size="sm" aria-label={t("leaveEmptyField", { field: label })} onClick={() => set("")}>
            {t("leaveEmpty")}
          </Button>
        </div>
      )}
    </Field>
  );
}
