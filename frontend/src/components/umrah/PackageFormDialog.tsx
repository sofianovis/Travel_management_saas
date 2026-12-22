"use client";

import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle, Loader2 } from "lucide-react";
import { useTranslations } from "use-intl";
import { SelectField } from "@/components/form/SelectField";
import { useCan } from "@/components/shell/SessionContext";
import { TextField } from "@/components/form/TextField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup, FieldLegend, FieldSet } from "@/components/ui/field";
import { api } from "@/lib/api/client";
import { queryKeys, useAirlines, useAirports, useApiAction, useHotels } from "@/lib/api/queries";
import type { UmrahPackage } from "@/lib/api/types";
import { PACKAGE_STATUSES, ROOM_TYPES } from "@/lib/api/values";
import { emptyPackage, packageSchema, toPackageFormValues, toPackagePayload, type PackageMoneyField } from "@/lib/forms/umrah";
import { useOptions } from "@/lib/i18n/use-options";
import { HOTEL_COST, KIND_PRICE, ROOM_PRICE } from "@/lib/umrah/travellers";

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

/** The platform's hotels carry their city as it was typed, in Arabic or in French. */
const CITY = { makkah: /مكة|mecque|makkah/i, madinah: /المدينة|m[eé]dine|madinah/i };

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
  const t = useTranslations("umrah.form");
  const common = useTranslations("common");
  const labels = useTranslations("labels");
  const options = useOptions();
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
  const hotelsIn = (city: RegExp) => hotels.filter((h) => city.test(h.city));

  // Costs are only shown and sent with the right to see profits.
  const seeCosts = useCan()("profit.view");

  const onSubmit = handleSubmit(async (values) => {
    const payload = toPackagePayload(values, seeCosts);
    const result = await run(() => (editing ? api.patch(`/umrah/${editing.id}`, payload) : api.post("/umrah", payload)), {
      success: editing ? t("saved") : t("created"),
      invalidate: [queryKeys.umrah],
      fallback: t("saveFailed"),
    });
    // On a refusal the dialog stays open with what was typed.
    if (result.ok) onDone();
  });

  const select = (
    name: "flight" | "departurePort" | "arrivalPort" | "makkahHotel" | "madinahHotel",
    label: string,
    items: Parameters<typeof nameOptions>[0],
  ) => <SelectField control={control} name={name} label={label} options={nameOptions(items, editing?.[name] ?? "")} emptyLabel={t("unset")} />;
  const amount = (name: PackageMoneyField, label: string) => (
    <TextField key={name} control={control} name={name} label={label} inputMode="decimal" dir="ltr" placeholder="0" autoComplete="off" />
  );
  const byRoom = (fields: typeof ROOM_PRICE | typeof HOTEL_COST) => (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-5">{ROOM_TYPES.map((room) => amount(fields[room], labels(`roomType.${room}`)))}</div>
  );

  return (
    <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogHeader className="shrink-0 border-b bg-muted/50 p-6 pe-12">
        <DialogTitle className="text-xl font-bold">{editing ? t("edit", { name: editing.name }) : t("create")}</DialogTitle>
        <DialogDescription className="text-xs">{t("description")}</DialogDescription>
      </DialogHeader>

      <div className="relative min-h-0 flex-1 overflow-y-auto p-6">
        <FieldGroup>
          <FieldSet>
            <FieldLegend>{t("basics")}</FieldLegend>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
              <TextField control={control} name="name" label={t("name")} placeholder={t("nameHint")} className="md:col-span-2" />
              <SelectField control={control} name="status" label={t("status")} options={options("packageStatus", PACKAGE_STATUSES)} />
              <TextField control={control} name="capacity" label={t("capacity")} inputMode="numeric" dir="ltr" autoComplete="off" />
            </div>
          </FieldSet>

          <FieldSet>
            <FieldLegend>{t("trip")}</FieldLegend>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
              <TextField control={control} name="departure" label={t("departure")} type="date" />
              <TextField control={control} name="departureTime" label={t("departureTime")} type="time" />
              <TextField control={control} name="returnDate" label={t("return")} type="date" min={departure || undefined} />
              <TextField control={control} name="returnTime" label={t("returnTime")} type="time" />
              {select(
                "flight",
                t("airline"),
                airlines.map((a) => ({ name: a.name, detail: a.code })),
              )}
              {select("departurePort", t("departurePort"), airportItems)}
              {select("arrivalPort", t("arrivalPort"), airportItems)}
              <TextField control={control} name="guideName" label={t("guide")} />
            </div>
          </FieldSet>

          <FieldSet>
            <FieldLegend>{t("hotels")}</FieldLegend>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {select("makkahHotel", t("makkahHotel"), hotelsIn(CITY.makkah))}
              {select("madinahHotel", t("madinahHotel"), hotelsIn(CITY.madinah))}
            </div>
          </FieldSet>

          <FieldSet>
            <FieldLegend>{t("prices")}</FieldLegend>
            {byRoom(ROOM_PRICE)}
            <p className="text-sm font-medium">{t("childPrices")}</p>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {(["child_bed", "child_no_bed", "infant"] as const).map((kind) => amount(KIND_PRICE[kind], labels(`pilgrimKind.${kind}`)))}
            </div>
            <p className="text-xs text-muted-foreground">{t("childNote")}</p>
            {editing && editing.booked + editing.infants > 0 && <p className="text-xs text-muted-foreground">{t("priceNote")}</p>}
          </FieldSet>

          {seeCosts && (
            <FieldSet>
              <FieldLegend>{t("costs")}</FieldLegend>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {amount("costFlight", t("flight"))}
                {amount("costFlightInfant", t("flightInfant"))}
                {amount("costVisa", t("visa"))}
              </div>
              <p className="text-sm font-medium">{t("hotelCosts")}</p>
              {byRoom(HOTEL_COST)}
            </FieldSet>
          )}
        </FieldGroup>
      </div>

      <DialogFooter className="m-0 shrink-0 border-t bg-card p-4">
        <Button type="button" variant="outline" onClick={onDone}>
          {common("cancel")}
        </Button>
        <Button type="submit" disabled={formState.isSubmitting}>
          {formState.isSubmitting ? <Loader2 className="animate-spin" aria-hidden /> : <CheckCircle aria-hidden />}
          {editing ? common("saveChanges") : t("submit")}
        </Button>
      </DialogFooter>
    </form>
  );
}
