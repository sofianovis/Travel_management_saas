"use client";

import type { KeyboardEvent } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, UserPlus } from "lucide-react";
import { useTranslations } from "use-intl";
import { DuplicateWarning, type DocumentHolder } from "@/components/customers/DuplicateWarning";
import { SelectField } from "@/components/form/SelectField";
import { TextField } from "@/components/form/TextField";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api/client";
import { queryKeys, useApiAction } from "@/lib/api/queries";
import type { Customer } from "@/lib/api/types";
import { GENDERS } from "@/lib/api/values";
import { FAMILY_HEAD, FAMILY_RELATIONS, familyKey, RELATION_GENDER } from "@/lib/family";
import { useOptions } from "@/lib/i18n/use-options";
import { useStoredLabels } from "@/lib/i18n/use-stored-labels";
import { businessToday } from "@/lib/format";
import { quickCustomerSchema, type QuickCustomerValues } from "@/lib/forms/umrah";

/**
 * Creates a customer file without leaving the booking. With a payer, the new
 * file joins their family. Not a <form>: it sits inside the booking's form,
 * and HTML does not allow one form in another.
 */
export function QuickCustomer({
  payer,
  onCreated,
  onCancel,
}: {
  payer: Pick<Customer, "id" | "name" | "familyId"> | null;
  onCreated: (customer: Customer) => void;
  onCancel: () => void;
}) {
  const t = useTranslations("umrah.quick");
  const common = useTranslations("common");
  const duplicate = useTranslations("customers.duplicate");
  const options = useOptions();
  const stored = useStoredLabels();
  const relations = FAMILY_RELATIONS.map((value) => ({ value, label: stored.relation(value) }));
  const run = useApiAction();
  const { control, handleSubmit, formState, setValue } = useForm<QuickCustomerValues>({
    resolver: zodResolver(quickCustomerSchema),
    defaultValues: { name: "", phone: "", passport: "", dateOfBirth: "", gender: "", familyRelation: "قريب" },
  });
  const passport = useWatch({ control, name: "passport" });

  /** The passport typed is already on file: that customer is used, and no file is created. */
  const chooseExisting = async (holder: DocumentHolder) => {
    const result = await run(() => api.get<Customer>(`/customers/${holder.id}`), { fallback: t("failed") });
    if (result.ok) onCreated(result.data);
  };

  const save = handleSubmit(async ({ familyRelation, ...person }) => {
    const result = await run(
      async () => {
        const family = payer ? { familyId: familyKey(payer), familyRelation } : {};
        const customer = await api.post<Customer>("/customers", { ...person, ...family });
        // The payer becomes the head of the family they just started.
        if (payer && !payer.familyId) await api.patch(`/customers/${payer.id}`, { familyId: payer.id, familyRelation: FAMILY_HEAD });
        return customer;
      },
      { success: t("created"), invalidate: [queryKeys.customers], fallback: t("failed") },
    );
    if (result.ok) onCreated(result.data);
  });

  // Enter saves this file instead of submitting the booking around it.
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "Enter" || !(e.target instanceof HTMLInputElement)) return;
    e.preventDefault();
    void save();
  };

  return (
    <div role="group" aria-label={t("label")} onKeyDown={onKeyDown} className="space-y-4 rounded-xl border border-dashed bg-muted/50 p-4">
      <p className="text-sm font-bold">{payer ? t("inFamily", { name: payer.name }) : t("forPayer")}</p>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <TextField control={control} name="name" label={t("name")} autoComplete="off" autoFocus />
        <TextField control={control} name="phone" label={t("phone")} type="tel" dir="ltr" placeholder="055..." autoComplete="off" />
        <TextField control={control} name="passport" label={t("passport")} dir="ltr" autoComplete="off" />
        <TextField control={control} name="dateOfBirth" label={t("birth")} type="date" max={businessToday()} />
        {payer && (
          <SelectField
            control={control}
            name="familyRelation"
            label={t("relation")}
            options={relations}
            onChange={(relation) => {
              const gender = RELATION_GENDER[relation];
              if (gender) setValue("gender", gender);
            }}
          />
        )}
        <SelectField control={control} name="gender" label={t("gender")} options={options("gender", GENDERS)} emptyLabel={t("genderUnknown")} />
      </div>
      <DuplicateWarning passport={passport} except={null} actionLabel={duplicate("use")} onAction={(holder) => void chooseExisting(holder)} />
      <div className="flex gap-2">
        <Button type="button" size="sm" onClick={() => void save()} disabled={formState.isSubmitting}>
          {formState.isSubmitting ? <Loader2 className="animate-spin" aria-hidden /> : <UserPlus aria-hidden />} {t("submit")}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          {common("cancel")}
        </Button>
      </div>
    </div>
  );
}
