"use client";

import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle, Loader2, Plus } from "lucide-react";
import { useTranslations } from "use-intl";
import { Latest } from "@/components/form/Latest";
import { SelectField } from "@/components/form/SelectField";
import { useCan } from "@/components/shell/SessionContext";
import { TextField } from "@/components/form/TextField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup, FieldLegend, FieldSet } from "@/components/ui/field";
import { api } from "@/lib/api/client";
import { queryKeys, useAirlines, useAirports, useApiAction, useUmrahFlights } from "@/lib/api/queries";
import type { ProgrammeFlight, UmrahFlight, UmrahPackage, UmrahPackageDetail } from "@/lib/api/types";
import { PACKAGE_STATUSES, ROOM_TYPES } from "@/lib/api/values";
import { emptyPackage, packageSchema, toPackageFormValues, toPackagePayload, TOGETHER, tripFields, type PackageMoneyField } from "@/lib/forms/umrah";
import type { FlightFormValues } from "@/lib/forms/umrah-flight";
import { businessToday } from "@/lib/format";
import { useFlightText } from "@/lib/i18n/use-flight-text";
import { useOptions } from "@/lib/i18n/use-options";
import { editOf } from "@/lib/saving/edit";
import type { Save } from "@/lib/saving/save";
import { freeOnFlight, groupLanding, legsOfTrip } from "@/lib/umrah/flight";
import { isSeason, proposedSeason } from "@/lib/umrah/season";
import { HOTEL_COST, KIND_PRICE, ROOM_PRICE } from "@/lib/umrah/travellers";
import { StaysFields } from "./StaysFields";
import { FlightFormDialog, type FlightFormTarget } from "./flights/FlightFormDialog";
import { FlightSummary } from "./flights/FlightSummary";
import { usePackageFieldNames } from "./use-package-field-names";

export type PackageFormTarget = { kind: "create" } | { kind: "edit"; pkg: UmrahPackage };

/** Creates or edits an Umrah package: trip, season, hotels, prices and costs. The rest of the offer has its own window (OfferFormDialog). */
export function PackageFormDialog({
  target,
  onClose,
  onSaved,
}: {
  target: PackageFormTarget | null;
  onClose: () => void;
  onSaved?: (pkg: UmrahPackage) => void;
}) {
  const t = useTranslations("umrah.form");
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        // A click outside must not discard typed data.
        onInteractOutside={(e) => e.preventDefault()}
        className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl"
      >
        {target?.kind === "edit" && (
          <Latest
            key={target.pkg.id}
            title={t("edit", { name: target.pkg.name })}
            read={() => api.get<UmrahPackageDetail>(`/umrah/${target.pkg.id}`)}
          >
            {(pkg) => <PackageForm target={{ kind: "edit", pkg }} onDone={onClose} onSaved={onSaved} />}
          </Latest>
        )}
        {target?.kind === "create" && <PackageForm target={target} onDone={onClose} onSaved={onSaved} />}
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

/** The flights a programme can take: its own, those still to come, and one entered from here; in the order they leave. */
function useFlightChoices(own: ProgrammeFlight | null) {
  const { data: next = [] } = useUmrahFlights({ from: businessToday() });
  const [entered, setEntered] = useState<UmrahFlight | null>(null);
  const known = [own, entered, ...next].filter((flight) => flight !== null);
  const flights = [...new Map(known.map((flight) => [flight.id, flight])).values()];
  flights.sort((a, b) => a.outbound[0].date.localeCompare(b.outbound[0].date));
  return { flights, setEntered };
}

function PackageForm({ target, onDone, onSaved }: { target: PackageFormTarget; onDone: () => void; onSaved?: (pkg: UmrahPackage) => void }) {
  const editing = target.kind === "edit" ? target.pkg : null;
  const t = useTranslations("umrah.form");
  const common = useTranslations("common");
  const labels = useTranslations("labels");
  const options = useOptions();
  const run = useApiAction();
  const names = usePackageFieldNames();
  const { data: airlines = [] } = useAirlines();
  const { data: airports = [] } = useAirports();

  const flightWords = useTranslations("umrahFlights");
  const flightText = useFlightText();
  const { flights, setEntered } = useFlightChoices(editing?.flight ?? null);
  const [flightForm, setFlightForm] = useState<FlightFormTarget | null>(null);

  const { control, handleSubmit, formState, getValues, setValue, trigger } = useForm({
    resolver: zodResolver(packageSchema),
    defaultValues: editing ? toPackageFormValues(editing) : emptyPackage,
    mode: "onTouched",
  });
  const [departure, season, flightId] = useWatch({ control, name: ["departure", "season", "flightId"] });
  const flight = flights.find(({ id }) => id === flightId) ?? null;
  // While a year is being typed ("0002-…") the date has no season: today's is shown.
  const proposed = [proposedSeason(departure), proposedSeason(null)].find(isSeason) ?? 0;
  // The neighbours cover a trip on the edge of two seasons; what was chosen stays in the list.
  const seasons = [...new Set([String(proposed + 1), season, String(proposed - 1)])].filter(Boolean);

  const airportItems = airports.map((a) => ({ name: a.name, detail: a.code }));

  /** The trip becomes the flight's; without a flight it stays as it is, to be corrected. */
  const takeTrip = (chosen: ProgrammeFlight | undefined) => {
    if (!chosen) return;
    const trip = tripFields(chosen);
    for (const field of Object.keys(trip) as Array<keyof typeof trip>) {
      setValue(field, trip[field], { shouldDirty: true, shouldValidate: formState.isSubmitted });
    }
  };
  /** The form of a new flight starts with the trip already typed here. */
  const newFlight = () => {
    const typed = getValues();
    const withCode = (name: string) => {
      const code = airports.find((a) => a.name === name)?.code;
      return code ? `${name} (${code})` : name;
    };
    const trip = legsOfTrip({ ...typed, departurePort: withCode(typed.departurePort), arrivalPort: withCode(typed.arrivalPort) });
    setFlightForm({ kind: "create", trip: trip as Pick<FlightFormValues, "outbound" | "return"> });
  };
  const flightEntered = (entered: UmrahFlight) => {
    setEntered(entered);
    setValue("flightId", entered.id, { shouldDirty: true });
    takeTrip(entered);
  };

  // Costs are only shown and sent with the right to see profits.
  const seeCosts = useCan()("profit.view");

  const onSubmit = handleSubmit(async (values) => {
    const payload = toPackagePayload(values, seeCosts);
    const send = (save: Save) =>
      editing
        ? save.edit<UmrahPackage>(
            `/umrah/${editing.id}`,
            editOf(toPackagePayload(toPackageFormValues(editing), seeCosts), payload, editing, TOGETHER),
            names,
          )
        : save.post<UmrahPackage>("/umrah", payload);
    const result = await run(send, {
      success: editing ? t("saved") : t("created"),
      invalidate: [queryKeys.umrah],
      fallback: t("saveFailed"),
    });
    // On a refusal the dialog stays open with what was typed.
    if (result.ok && result.data) onSaved?.(result.data);
    if (result.over) onDone();
  });

  const select = (name: "airline" | "departurePort" | "arrivalPort", label: string, items: Parameters<typeof nameOptions>[0]) => (
    <SelectField control={control} name={name} label={label} options={nameOptions(items, editing?.[name] ?? "")} emptyLabel={t("unset")} />
  );
  const amount = (name: PackageMoneyField, label: string) => (
    <TextField key={name} control={control} name={name} label={label} inputMode="decimal" dir="ltr" placeholder="0" autoComplete="off" />
  );
  const byRoom = (fields: typeof ROOM_PRICE | typeof HOTEL_COST) => (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-5">{ROOM_TYPES.map((room) => amount(fields[room], labels(`roomType.${room}`)))}</div>
  );

  return (
    <>
      <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
        <DialogHeader className="shrink-0 border-b bg-muted/50 p-6 pe-12">
          <DialogTitle className="text-xl font-bold">{editing ? t("edit", { name: editing.name }) : t("create")}</DialogTitle>
          <DialogDescription className="text-xs">{t("description")}</DialogDescription>
        </DialogHeader>

        <div className="relative min-h-0 flex-1 overflow-y-auto p-6">
          <FieldGroup>
            <FieldSet>
              <FieldLegend>{t("basics")}</FieldLegend>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-5">
                <TextField control={control} name="name" label={t("name")} placeholder={t("nameHint")} className="md:col-span-2" />
                <SelectField control={control} name="status" label={t("status")} options={options("packageStatus", PACKAGE_STATUSES)} />
                <SelectField
                  control={control}
                  name="season"
                  label={t("season")}
                  options={seasons.sort().map((value) => ({ value, label: value }))}
                  emptyLabel={t("seasonProposed", { season: String(proposed) })}
                />
                <TextField control={control} name="capacity" label={t("capacity")} inputMode="numeric" dir="ltr" autoComplete="off" />
              </div>
            </FieldSet>

            <FieldSet>
              <FieldLegend>{t("trip")}</FieldLegend>
              <SelectField
                control={control}
                name="flightId"
                label={flightWords("programme.title")}
                options={flights.map((choice) => {
                  const name = flightText.name(choice);
                  const left = freeOnFlight(choice);
                  return { value: choice.id, label: left === null ? name : flightWords("programme.option", { name, count: left }) };
                })}
                emptyLabel={flightWords("programme.typed")}
                onChange={(id) => takeTrip(flights.find((choice) => choice.id === id))}
              />
              {flight ? (
                <div className="space-y-3 rounded-xl border bg-muted/30 p-4">
                  <FlightSummary flight={flight} />
                  <p className="text-xs text-muted-foreground">{flightWords("programme.help")}</p>
                </div>
              ) : (
                <>
                  <div>
                    <Button type="button" variant="outline" size="sm" onClick={newFlight}>
                      <Plus aria-hidden /> {flightWords("new")}
                    </Button>
                  </div>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                    <TextField control={control} name="departure" label={t("departure")} type="date" />
                    <TextField control={control} name="departureTime" label={t("departureTime")} type="time" />
                    <TextField control={control} name="returnDate" label={t("return")} type="date" min={departure || undefined} />
                    <TextField control={control} name="returnTime" label={t("returnTime")} type="time" />
                    {select(
                      "airline",
                      t("airline"),
                      airlines.map((a) => ({ name: a.name, detail: a.code })),
                    )}
                    {select("departurePort", t("departurePort"), airportItems)}
                    {select("arrivalPort", t("arrivalPort"), airportItems)}
                  </div>
                </>
              )}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <TextField control={control} name="guideName" label={t("guide")} />
                <TextField
                  control={control}
                  name="guidePhoneSaudi"
                  label={t("guidePhoneSaudi")}
                  description={t("guidePhoneHelp")}
                  type="tel"
                  dir="ltr"
                  autoComplete="off"
                />
                <TextField control={control} name="guidePhone" label={t("guidePhone")} type="tel" dir="ltr" autoComplete="off" />
              </div>
            </FieldSet>

            <StaysFields control={control} setValue={setValue} trigger={trigger} landing={groupLanding(flight)} />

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
      {/* Outside this form: sending the flight must not send the programme. */}
      <FlightFormDialog target={flightForm} onClose={() => setFlightForm(null)} onSaved={flightEntered} />
    </>
  );
}
