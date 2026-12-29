"use client";

import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, UserPlus } from "lucide-react";
import { useTranslations } from "use-intl";
import { DuplicateWarning, SimilarWarning, type DocumentHolder } from "./DuplicateWarning";
import { SelectField } from "@/components/form/SelectField";
import { TextField } from "@/components/form/TextField";
import { Button } from "@/components/ui/button";
import { LoseTextDialog, useTyped } from "@/components/ui/window-guard";
import { api } from "@/lib/api/client";
import { familyToJoin } from "@/lib/api/family";
import { queryKeys, useApiAction } from "@/lib/api/queries";
import type { Customer } from "@/lib/api/types";
import { GENDERS } from "@/lib/api/values";
import { FAMILY_RELATIONS, RELATION_GENDER } from "@/lib/family";
import { useOptions } from "@/lib/i18n/use-options";
import { useStoredLabels } from "@/lib/i18n/use-stored-labels";
import { businessToday } from "@/lib/format";
import { quickCustomerSchema, type QuickCustomerValues } from "@/lib/forms/umrah";

/**
 * Creates a customer file without leaving the booking. With a payer, the new
 * file joins their family. `start`: what was typed before it opened. Not a
 * <form>: it sits inside the booking's form, and HTML does not allow one form
 * in another.
 */
export function QuickCustomer({
  payer,
  start,
  onCreated,
  onCancel,
  onTyped,
}: {
  payer: Pick<Customer, "id" | "name" | "familyId"> | null;
  start?: { name: string; phone: string };
  onCreated: (customer: Customer) => void;
  onCancel: () => void;
  /** Whether something typed here is not saved. */
  onTyped?: (typed: boolean) => void;
}) {
  const t = useTranslations("customers.quick");
  const common = useTranslations("common");
  const duplicate = useTranslations("customers.duplicate");
  const familyNames = { familyId: { label: useTranslations("customers.form")("tabs.family"), text: null } };
  const options = useOptions();
  const stored = useStoredLabels();
  const relations = FAMILY_RELATIONS.map((value) => ({ value, label: stored.relation(value) }));
  const run = useApiAction();
  const { control, handleSubmit, formState, setValue } = useForm<QuickCustomerValues>({
    resolver: zodResolver(quickCustomerSchema),
    defaultValues: { name: "", phone: "", passport: "", passportExpiry: "", dateOfBirth: "", gender: "", familyRelation: "قريب", ...start },
  });
  const [name, phone, passport, dateOfBirth] = useWatch({ control, name: ["name", "phone", "passport", "dateOfBirth"] });
  const typed = formState.isDirty;
  useTyped(typed, formState.isSubmitting);
  const tell = useEffectEvent((typed: boolean) => onTyped?.(typed));
  useEffect(() => {
    tell(typed);
    return () => tell(false);
  }, [typed]);
  const [asking, setAsking] = useState(false);

  /** The person typed is already on file: that customer is used, and no file is created. */
  const chooseExisting = async (holder: DocumentHolder) => {
    const result = await run(() => api.get<Customer>(`/customers/${holder.id}`), { fallback: t("failed") });
    // The number just typed serves this booking when the file has none.
    if (result.ok) onCreated({ ...result.data, phone: result.data.phone || phone.trim() || null });
  };

  const submit = handleSubmit(async ({ familyRelation, ...person }) => {
    const result = await run(
      async (save) => {
        // The payer's family first: if the file is then refused, nothing is left half done.
        const family = payer ? { familyId: await familyToJoin(save, payer, familyNames), familyRelation } : {};
        return save.post<Customer>("/customers", { ...person, ...family });
      },
      { success: t("created"), invalidate: [queryKeys.customers], fallback: t("failed") },
    );
    if (result.ok) onCreated(result.data);
    // Recorded, or perhaps: it is chosen from the list.
    else if (result.over) onCancel();
  });

  // Enter pressed twice, or held, creates one file.
  const saving = useRef(false);
  const save = async () => {
    if (saving.current) return;
    saving.current = true;
    try {
      await submit();
    } finally {
      saving.current = false;
    }
  };

  // Enter saves this file instead of submitting the booking around it.
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "Enter" || !(e.target instanceof HTMLInputElement)) return;
    e.preventDefault();
    void save();
  };

  return (
    <div role="group" aria-label={t("label")} onKeyDown={onKeyDown} className="space-y-4 rounded-xl border border-dashed bg-muted/50 p-4">
      <p className="text-sm font-bold">{payer ? t("inFamily", { name: payer.name }) : t("label")}</p>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <TextField control={control} name="name" required label={t("name")} autoComplete="off" autoFocus />
        <TextField control={control} name="phone" label={t("phone")} type="tel" dir="ltr" placeholder="055..." autoComplete="off" />
        <TextField control={control} name="passport" label={t("passport")} dir="ltr" autoComplete="off" />
        <TextField control={control} name="passportExpiry" label={t("passportExpiry")} type="date" />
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
      <SimilarWarning
        typed={{ name: name.trim(), nameLatin: "", phone: phone.trim(), dateOfBirth, passport: passport.trim(), nin: "" }}
        actionLabel={duplicate("use")}
        onAction={(customer) => void chooseExisting(customer)}
      />
      <div className="flex gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => void save()} disabled={formState.isSubmitting}>
          {formState.isSubmitting ? <Loader2 className="animate-spin" aria-hidden /> : <UserPlus aria-hidden />} {t("submit")}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => (typed ? setAsking(true) : onCancel())}>
          {common("cancel")}
        </Button>
      </div>
      <LoseTextDialog open={asking} onStay={() => setAsking(false)} onLeave={onCancel} />
    </div>
  );
}
