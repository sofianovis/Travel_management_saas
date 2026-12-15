"use client";

import type { KeyboardEvent } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, UserPlus } from "lucide-react";
import { SelectField } from "@/components/form/SelectField";
import { TextField } from "@/components/form/TextField";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api/client";
import { queryKeys, useApiAction } from "@/lib/api/queries";
import type { Customer } from "@/lib/api/types";
import { FAMILY_HEAD, FAMILY_RELATIONS, familyKey } from "@/lib/family";
import { quickCustomerSchema, type QuickCustomerValues } from "@/lib/forms/umrah";

const RELATION_OPTIONS = FAMILY_RELATIONS.map((value) => ({ value, label: value }));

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
  const run = useApiAction();
  const { control, handleSubmit, formState } = useForm<QuickCustomerValues>({
    resolver: zodResolver(quickCustomerSchema),
    defaultValues: { name: "", phone: "", passport: "", dateOfBirth: "", familyRelation: "قريب" },
  });

  const save = handleSubmit(async ({ familyRelation, ...person }) => {
    const result = await run(
      async () => {
        const family = payer ? { familyId: familyKey(payer), familyRelation } : {};
        const customer = await api.post<Customer>("/customers", { ...person, ...family });
        // The payer becomes the head of the family they just started.
        if (payer && !payer.familyId) await api.patch(`/customers/${payer.id}`, { familyId: payer.id, familyRelation: FAMILY_HEAD });
        return customer;
      },
      { success: "تم إنشاء ملف العميل", invalidate: [queryKeys.customers], fallback: "تعذر إنشاء الملف" },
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
    <div role="group" aria-label="ملف عميل جديد" onKeyDown={onKeyDown} className="space-y-4 rounded-xl border border-dashed bg-muted/50 p-4">
      <p className="text-sm font-bold">{payer ? `ملف جديد في عائلة ${payer.name}` : "ملف جديد للعميل الدافع"}</p>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <TextField control={control} name="name" label="الاسم الكامل" autoComplete="off" autoFocus />
        <TextField control={control} name="phone" label="الهاتف" type="tel" dir="ltr" placeholder="055..." autoComplete="off" />
        <TextField control={control} name="passport" label="رقم الجواز" dir="ltr" autoComplete="off" />
        <TextField control={control} name="dateOfBirth" label="تاريخ الميلاد" type="date" />
        {payer && <SelectField control={control} name="familyRelation" label="صلة القرابة" options={RELATION_OPTIONS} />}
      </div>
      <div className="flex gap-2">
        <Button type="button" size="sm" onClick={() => void save()} disabled={formState.isSubmitting}>
          {formState.isSubmitting ? <Loader2 className="animate-spin" aria-hidden /> : <UserPlus aria-hidden />} إنشاء وإضافة
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          إلغاء
        </Button>
      </div>
    </div>
  );
}
