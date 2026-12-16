"use client";

import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle, Loader2 } from "lucide-react";
import { SelectField } from "@/components/form/SelectField";
import { TextField } from "@/components/form/TextField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup, FieldLegend, FieldSet } from "@/components/ui/field";
import { api } from "@/lib/api/client";
import { queryKeys, useAirlines, useAirports, useApiAction, useHotels } from "@/lib/api/queries";
import type { UmrahPackage } from "@/lib/api/types";
import { emptyPackage, packageSchema, toPackageFormValues, toPackagePayload } from "@/lib/forms/umrah";
import { PACKAGE_STATUS_OPTIONS } from "@/lib/labels";

export type PackageFormTarget = { kind: "create" } | { kind: "edit"; pkg: UmrahPackage };

/** Creates or edits an Umrah package. */
export function PackageFormDialog({ target, onClose }: { target: PackageFormTarget | null; onClose: () => void }) {
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        // A click outside must not discard typed data.
        onInteractOutside={(e) => e.preventDefault()}
        className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl"
      >
        {target && <PackageForm key={target.kind === "edit" ? target.pkg.id : "new"} target={target} onDone={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Names to choose from, each once. The value already stored stays in the
 * list even when the platform's list no longer has it, so saving the form
 * never changes it silently.
 */
function nameOptions(items: ReadonlyArray<{ name: string; detail?: string | null }>, stored: string) {
  const labels = new Map(items.map(({ name, detail }) => [name, detail ? `${name} (${detail})` : name]));
  if (stored && !labels.has(stored)) labels.set(stored, stored);
  return [...labels].map(([value, label]) => ({ value, label }));
}

function PackageForm({ target, onDone }: { target: PackageFormTarget; onDone: () => void }) {
  const editing = target.kind === "edit" ? target.pkg : null;
  const run = useApiAction();
  const { data: airlines = [] } = useAirlines();
  const { data: airports = [] } = useAirports();
  const { data: hotels = [] } = useHotels();

  const { control, handleSubmit, formState } = useForm({
    resolver: zodResolver(packageSchema),
    defaultValues: editing ? toPackageFormValues(editing) : emptyPackage,
    mode: "onTouched",
  });
  const departure = useWatch({ control, name: "departure" });

  const airportItems = airports.map((a) => ({ name: a.name, detail: a.code }));
  const hotelsIn = (city: string) => hotels.filter((h) => h.city.includes(city));

  const onSubmit = handleSubmit(async (values) => {
    const payload = toPackagePayload(values);
    const result = await run(() => (editing ? api.patch(`/umrah/${editing.id}`, payload) : api.post("/umrah", payload)), {
      success: editing ? "تم حفظ التعديلات" : "تم إنشاء البرنامج",
      invalidate: [queryKeys.umrah],
      fallback: "تعذر حفظ البرنامج",
    });
    // On a refusal the dialog stays open with what was typed.
    if (result.ok) onDone();
  });

  const select = (
    name: "flight" | "departurePort" | "arrivalPort" | "makkahHotel" | "madinahHotel",
    label: string,
    items: Parameters<typeof nameOptions>[0],
  ) => <SelectField control={control} name={name} label={label} options={nameOptions(items, editing?.[name] ?? "")} emptyLabel="غير محدد" />;
  const amount = (name: "priceQuad" | "priceTriple" | "priceDouble" | "costFlight" | "costHotel" | "costVisa", label: string) => (
    <TextField control={control} name={name} label={label} inputMode="decimal" dir="ltr" placeholder="0" autoComplete="off" />
  );

  return (
    <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogHeader className="shrink-0 border-b bg-muted/50 p-6 pe-12">
        <DialogTitle className="text-xl font-bold">{editing ? `تعديل ${editing.name}` : "برنامج عمرة جديد"}</DialogTitle>
        <DialogDescription className="text-xs">يمكن حفظ المسودة ناقصة، وتُستقبل الحجوزات بعد فتح التسجيل.</DialogDescription>
      </DialogHeader>

      <div className="min-h-0 flex-1 overflow-y-auto p-6">
        <FieldGroup>
          <FieldSet>
            <FieldLegend>البيانات الأساسية</FieldLegend>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
              <TextField control={control} name="name" label="اسم البرنامج" placeholder="مثال: عمرة رمضان - 15 يوم" className="md:col-span-2" />
              <SelectField control={control} name="status" label="الحالة" options={PACKAGE_STATUS_OPTIONS} />
              <TextField control={control} name="capacity" label="عدد المقاعد" inputMode="numeric" dir="ltr" autoComplete="off" />
            </div>
          </FieldSet>

          <FieldSet>
            <FieldLegend>الرحلة</FieldLegend>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
              <TextField control={control} name="departure" label="تاريخ الذهاب" type="date" />
              <TextField control={control} name="departureTime" label="وقت الذهاب" type="time" />
              <TextField control={control} name="returnDate" label="تاريخ العودة" type="date" min={departure || undefined} />
              <TextField control={control} name="returnTime" label="وقت العودة" type="time" />
              {select(
                "flight",
                "الخطوط الجوية",
                airlines.map((a) => ({ name: a.name, detail: a.code })),
              )}
              {select("departurePort", "مطار الإقلاع", airportItems)}
              {select("arrivalPort", "مطار الوصول", airportItems)}
              <TextField control={control} name="guideName" label="مشرف الرحلة" />
            </div>
          </FieldSet>

          <FieldSet>
            <FieldLegend>الفنادق</FieldLegend>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {select("makkahHotel", "فندق مكة المكرمة", hotelsIn("مكة"))}
              {select("madinahHotel", "فندق المدينة المنورة", hotelsIn("المدينة"))}
            </div>
          </FieldSet>

          <FieldSet>
            <FieldLegend>سعر البيع للشخص حسب الغرفة</FieldLegend>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {amount("priceQuad", "رباعية")}
              {amount("priceTriple", "ثلاثية")}
              {amount("priceDouble", "ثنائية")}
            </div>
            {editing && editing.booked > 0 && (
              <p className="text-xs text-muted-foreground">السعر الجديد يخص الحجوزات القادمة فقط. المعتمرون المسجلون يحتفظون بالسعر المتفق عليه.</p>
            )}
          </FieldSet>

          <FieldSet>
            <FieldLegend>تكلفة المعتمر الواحد (لحساب الربح المتوقع)</FieldLegend>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {amount("costFlight", "الطيران")}
              {amount("costHotel", "الفنادق")}
              {amount("costVisa", "التأشيرة والنقل")}
            </div>
          </FieldSet>
        </FieldGroup>
      </div>

      <DialogFooter className="m-0 shrink-0 border-t bg-card p-4">
        <Button type="button" variant="outline" onClick={onDone}>
          إلغاء
        </Button>
        <Button type="submit" disabled={formState.isSubmitting}>
          {formState.isSubmitting ? <Loader2 className="animate-spin" aria-hidden /> : <CheckCircle aria-hidden />}
          {editing ? "حفظ التعديلات" : "إنشاء البرنامج"}
        </Button>
      </DialogFooter>
    </form>
  );
}
