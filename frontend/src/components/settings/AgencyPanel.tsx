"use client";

import { Section } from "@/components/data/Section";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Save } from "lucide-react";
import { TextAreaField } from "@/components/form/TextAreaField";
import { TextField } from "@/components/form/TextField";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api/client";
import { queryKeys, useAgencySettings, useApiAction } from "@/lib/api/queries";
import type { AgencySettings } from "@/lib/api/types";
import { agencySchema, toAgencyValues, type AgencyFormValues } from "@/lib/forms/settings";
import { LogoField } from "./LogoField";

/** The agency's details, printed on receipts and contracts. */
export function AgencyPanel() {
  const { data } = useAgencySettings();
  if (!data) return <Skeleton className="h-96 w-full rounded-2xl" />;
  return <AgencyForm settings={data} />;
}

const GRID = "grid grid-cols-1 items-start gap-4 p-5 md:grid-cols-2";

function AgencyForm({ settings }: { settings: AgencySettings }) {
  const run = useApiAction();
  const { control, handleSubmit, formState, reset } = useForm<AgencyFormValues>({
    resolver: zodResolver(agencySchema),
    defaultValues: toAgencyValues(settings),
    mode: "onTouched",
  });
  const { dirtyFields, isDirty, isSubmitting } = formState;

  const onSubmit = handleSubmit(async (values) => {
    // Only what changed, so two admins editing different fields don't undo each other.
    const changed = Object.fromEntries(Object.entries(values).filter(([key]) => dirtyFields[key as keyof AgencyFormValues]));
    const result = await run(() => api.patch<AgencySettings>("/settings", changed), {
      success: "تم حفظ بيانات الوكالة",
      invalidate: [queryKeys.settings, queryKeys.activity],
    });
    if (result.ok) reset(toAgencyValues(result.data));
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      <Section title="البيانات الأساسية" description="تظهر في أعلى الوصولات والعقود المطبوعة، ما عدا الشعار.">
        <div className="grid grid-cols-1 items-start gap-5 p-5 lg:grid-cols-3">
          <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 lg:col-span-2">
            <TextField control={control} name="agencyName" label="اسم الوكالة" maxLength={120} />
            <TextField control={control} name="phone" label="رقم الهاتف" type="tel" dir="ltr" maxLength={20} />
            <TextField control={control} name="email" label="البريد الإلكتروني للوكالة" type="email" dir="ltr" maxLength={254} />
            <TextField control={control} name="address" label="العنوان" maxLength={300} />
          </div>
          <LogoField control={control} />
        </div>
      </Section>

      <Section title="أرقام التسجيل" description="ما يُملأ منها يُطبع تحت اسم الوكالة.">
        <div className={GRID}>
          <TextField control={control} name="rc" label="السجل التجاري (RC)" dir="ltr" maxLength={50} />
          <TextField control={control} name="nif" label="رقم التعريف الجبائي (NIF)" dir="ltr" maxLength={50} />
          <TextField control={control} name="nis" label="رقم التعريف الإحصائي (NIS)" dir="ltr" maxLength={50} />
          <TextField control={control} name="nai" label="رقم المادة (AI)" dir="ltr" maxLength={50} />
        </div>
      </Section>

      <Section title="الحساب البنكي والهدف الشهري" description="يُطبع الحساب على وصل الحجز ما دام فيه مبلغ متبقٍ، ليدفع العميل بالتحويل.">
        <div className={GRID}>
          <TextField control={control} name="bankName" label="البنك أو المؤسسة" placeholder="مثال: البنك الوطني الجزائري BNA" maxLength={120} />
          <TextField
            control={control}
            name="rib"
            label="رقم الحساب (RIB / RIP)"
            dir="ltr"
            inputMode="numeric"
            maxLength={30}
            description="20 رقماً، مع مسافات أو بدونها."
          />
          <TextField
            control={control}
            name="monthlyTarget"
            label="هدف المبيعات الشهري (دج)"
            dir="ltr"
            inputMode="decimal"
            description="يُقارن بمداخيل الشهر في لوحة التحكم."
          />
        </div>
      </Section>

      <Section title="شروط الوكالة" description="تُطبع أسفل وصولات الحجز وعقود العمرة.">
        <div className="space-y-4 p-5">
          <TextAreaField control={control} name="bookingTerms" label="شروط الحجز" maxLength={3000} className="min-h-28" />
          <TextAreaField control={control} name="cancellationPolicy" label="سياسة الإلغاء والاسترجاع" maxLength={3000} className="min-h-28" />
        </div>
      </Section>

      <Section title="التواصل" description="تُحفظ مع بيانات الوكالة ولا تُطبع على الوثائق.">
        <div className={GRID}>
          <TextField control={control} name="whatsapp" label="رقم واتساب" type="tel" dir="ltr" placeholder="+213..." maxLength={20} />
          <TextField control={control} name="workingHours" label="أوقات العمل" placeholder="الأحد - الخميس: 08:00 - 16:30" maxLength={200} />
          <TextField
            control={control}
            name="facebookUrl"
            label="صفحة فيسبوك"
            type="url"
            dir="ltr"
            placeholder="https://facebook.com/..."
            maxLength={300}
          />
          <TextField
            control={control}
            name="instagramUrl"
            label="حساب إنستغرام"
            type="url"
            dir="ltr"
            placeholder="https://instagram.com/..."
            maxLength={300}
          />
        </div>
      </Section>

      <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-3 rounded-2xl border border-gray-100 bg-card/95 p-4 shadow-sm backdrop-blur">
        {isDirty && <p className="text-sm text-muted-foreground">لديك تعديلات غير محفوظة.</p>}
        {isDirty && (
          <Button type="button" variant="outline" disabled={isSubmitting} onClick={() => reset()}>
            تراجع
          </Button>
        )}
        <Button type="submit" disabled={!isDirty || isSubmitting}>
          {isSubmitting ? <Loader2 className="animate-spin" aria-hidden /> : <Save aria-hidden />} حفظ التعديلات
        </Button>
      </div>
    </form>
  );
}
