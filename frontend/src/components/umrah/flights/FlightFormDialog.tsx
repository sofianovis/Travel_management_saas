"use client";

import { useEffect, useId } from "react";
import { useFieldArray, useForm, useWatch, type Control, type UseFormGetValues } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeftRight, CheckCircle, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";
import { Latest } from "@/components/form/Latest";
import { SelectField } from "@/components/form/SelectField";
import { TextField } from "@/components/form/TextField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup, FieldLegend, FieldSet } from "@/components/ui/field";
import { api } from "@/lib/api/client";
import { queryKeys, useAirlines, useAirports, useApiAction } from "@/lib/api/queries";
import type { FlightDirection, UmrahFlight } from "@/lib/api/types";
import { ARRIVAL_DAYS, emptyFlight, flightSchema, toFlightFormValues, toFlightPayload, type FlightFormValues } from "@/lib/forms/umrah-flight";
import { isolated } from "@/lib/format";
import { useFlightText } from "@/lib/i18n/use-flight-text";
import { editOf } from "@/lib/saving/edit";
import type { Save } from "@/lib/saving/save";
import { MAX_LEGS, completeLegs, proposedArrivalDays, wayBack, withStop, withoutLeg, type TypedLeg } from "@/lib/umrah/flight";

export type FlightFormTarget =
  /** `trip`: what was already typed in the programme. */
  { kind: "create"; trip?: Pick<FlightFormValues, "outbound" | "return"> } | { kind: "edit"; flight: UmrahFlight };

/** Enters or edits a flight: its planes there and back, with their stops, and the seats the airline keeps for the agency. */
export function FlightFormDialog({
  target,
  onClose,
  onSaved,
}: {
  target: FlightFormTarget | null;
  onClose: () => void;
  onSaved?: (flight: UmrahFlight) => void;
}) {
  const t = useTranslations("umrahFlights.form");
  const text = useFlightText();
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        // A click outside must not discard typed data.
        onInteractOutside={(e) => e.preventDefault()}
        className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl"
      >
        {target?.kind === "edit" && (
          <Latest
            key={target.flight.id}
            title={t("edit", { name: text.name(target.flight) })}
            read={() => api.get<UmrahFlight>(`/umrah/flights/${target.flight.id}`)}
          >
            {(flight) => <FlightForm target={{ kind: "edit", flight }} onDone={onClose} onSaved={onSaved} />}
          </Latest>
        )}
        {target?.kind === "create" && <FlightForm target={target} onDone={onClose} onSaved={onSaved} />}
      </DialogContent>
    </Dialog>
  );
}

function FlightForm({ target, onDone, onSaved }: { target: FlightFormTarget; onDone: () => void; onSaved?: (flight: UmrahFlight) => void }) {
  const editing = target.kind === "edit" ? target.flight : null;
  const t = useTranslations("umrahFlights.form");
  const flights = useTranslations("umrahFlights");
  const common = useTranslations("common");
  const text = useFlightText();
  const run = useApiAction();
  const { data: airlines = [] } = useAirlines();
  const { data: airports = [] } = useAirports();
  const lists = { airlines: useId(), airports: useId() };

  const { control, handleSubmit, formState, getValues, trigger } = useForm({
    resolver: zodResolver(flightSchema),
    defaultValues: target.kind === "edit" ? toFlightFormValues(target.flight) : { ...emptyFlight, ...target.trip },
    mode: "onTouched",
  });

  // One date corrected can settle the planes after it: after a refusal they are all checked again.
  const typed = useWatch({ control, name: ["outbound", "return"] });
  const { isSubmitted } = formState;
  useEffect(() => {
    if (isSubmitted) void trigger(["outbound", "return"]);
  }, [isSubmitted, trigger, typed]);

  const onSubmit = handleSubmit(async (values) => {
    const payload = toFlightPayload(values);
    const names = {
      outbound: { label: flights("direction.outbound"), text: null },
      return: { label: flights("direction.return"), text: null },
      seats: t("seats"),
      notes: t("notes"),
    };
    const send = (save: Save) =>
      editing
        ? save.edit<UmrahFlight>(`/umrah/flights/${editing.id}`, editOf(toFlightPayload(toFlightFormValues(editing)), payload, editing), names)
        : save.post<UmrahFlight>("/umrah/flights", payload);
    const result = await run(send, { success: editing ? t("saved") : t("created"), invalidate: [queryKeys.umrah], fallback: t("saveFailed") });
    // On a refusal the dialog stays open with what was typed.
    if (!result.ok || !result.data) return result.over ? onDone() : undefined;
    const toCheck = result.data.programmes.filter(({ problem }) => problem !== null);
    if (toCheck.length > 0) {
      toast.warning(t("checkHotels", { names: toCheck.map(({ name }) => isolated(name)).join(common("comma")) }), { duration: 15_000 });
    }
    onSaved?.(result.data);
    onDone();
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogHeader className="shrink-0 border-b bg-muted/50 p-6 pe-12">
        <DialogTitle className="text-xl font-bold">{editing ? t("edit", { name: text.name(editing) }) : t("create")}</DialogTitle>
        <DialogDescription className="text-xs">{t("description")}</DialogDescription>
      </DialogHeader>

      <div className="relative min-h-0 flex-1 overflow-y-auto p-6">
        <FieldGroup>
          <LegsFields direction="outbound" control={control} getValues={getValues} lists={lists} />
          <LegsFields direction="return" control={control} getValues={getValues} lists={lists} />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <TextField
              control={control}
              name="seats"
              label={t("seats")}
              inputMode="numeric"
              dir="ltr"
              autoComplete="off"
              description={t("seatsHelp")}
            />
            <TextField control={control} name="notes" label={t("notes")} placeholder={t("notesHint")} autoComplete="off" />
          </div>
          {editing && editing.programmes.length > 0 && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              {t("follow", { count: editing.programmes.length })}
            </p>
          )}
        </FieldGroup>
      </div>

      {/* Suggestions only: an airline or an airport the platform does not list can be typed. */}
      <datalist id={lists.airlines}>
        {airlines.map(({ id, name }) => (
          <option key={id} value={name} />
        ))}
      </datalist>
      <datalist id={lists.airports}>
        {airports.map(({ id, name, code }) => (
          <option key={id} value={`${name} (${code})`} />
        ))}
      </datalist>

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

/** The day a plane lands, counted from its take-off. */
const DAY_NAME = { "0": "same", "1": "next", "2": "later" } as const satisfies Record<(typeof ARRIVAL_DAYS)[number], string>;

type FormProps = { control: Control<FlightFormValues>; lists: { airlines: string; airports: string } };

/** The planes of one direction. */
function LegsFields({
  direction,
  control,
  getValues,
  lists,
}: FormProps & { direction: FlightDirection; getValues: UseFormGetValues<FlightFormValues> }) {
  const t = useTranslations("umrahFlights");
  const { fields, replace } = useFieldArray({ control, name: direction });
  const legs = useWatch({ control, name: direction });
  const outbound = useWatch({ control, name: "outbound" });
  // The rules work on text; the form only takes the days it lists.
  const write = (next: TypedLeg[]) => replace(next as FlightFormValues[FlightDirection]);
  const untouched = direction === "return" && legs.every(({ origin, destination }) => !origin && !destination);

  return (
    <FieldSet>
      <FieldLegend>{t(`direction.${direction}`)}</FieldLegend>
      {untouched && outbound[0]?.origin && outbound.at(-1)?.destination && (
        <div>
          <Button type="button" variant="outline" size="sm" onClick={() => write(keepingDate(wayBack(outbound), legs))}>
            <ArrowLeftRight aria-hidden /> {t("form.sameWay")}
          </Button>
        </div>
      )}
      {fields.map((field, index) => (
        <LegRow
          key={field.id}
          direction={direction}
          index={index}
          legs={legs}
          control={control}
          lists={lists}
          onRemove={fields.length > 1 ? () => write(withoutLeg(getValues(direction), index)) : undefined}
        />
      ))}
      {fields.length < MAX_LEGS && (
        <div>
          <Button type="button" variant="outline" size="sm" onClick={() => write(withStop(getValues(direction)))}>
            <Plus aria-hidden /> {t("form.addStop")}
          </Button>
        </div>
      )}
    </FieldSet>
  );
}

/** What was typed about the way back before its airports stays. */
const keepingDate = (next: TypedLeg[], [typed]: readonly TypedLeg[]) =>
  next.map((leg, index) =>
    index > 0 || !typed
      ? leg
      : { ...leg, date: typed.date, departureTime: typed.departureTime, number: typed.number, airline: typed.airline || leg.airline },
  );

function LegRow({
  direction,
  index,
  legs,
  control,
  lists,
  onRemove,
}: FormProps & { direction: FlightDirection; index: number; legs: TypedLeg[]; onRemove?: () => void }) {
  const t = useTranslations("umrahFlights");
  const leg = legs[index];
  if (!leg) return null;
  const several = legs.length > 1;
  const title = t("form.leg", { direction: t(`direction.${direction}`), number: String(index + 1) });
  const name = <F extends keyof TypedLeg>(field: F) => `${direction}.${index}.${field}` as const;

  return (
    <div role="group" aria-label={title} className="rounded-xl border bg-muted/30 p-4">
      {several && (
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="text-sm font-bold">{title}</p>
          {onRemove && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onRemove}
              aria-label={t("form.removeLeg", { number: String(index + 1) })}
              title={t("form.removeLeg", { number: String(index + 1) })}
              className="hover:bg-red-50 hover:text-red-600"
            >
              <Trash2 aria-hidden />
            </Button>
          )}
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <TextField
          control={control}
          name={name("origin")}
          label={t("form.origin")}
          list={lists.airports}
          autoComplete="off"
          // After a stop, the plane leaves from the airport of the stop unless another one is typed.
          placeholder={index > 0 ? completeLegs(legs)[index].origin : undefined}
          className="md:col-span-2"
        />
        <TextField
          control={control}
          name={name("destination")}
          label={t("form.destination")}
          list={lists.airports}
          autoComplete="off"
          className="md:col-span-2"
        />
        <TextField control={control} name={name("date")} label={t("form.date")} type="date" />
        <TextField control={control} name={name("departureTime")} label={t("form.departureTime")} type="time" />
        <TextField control={control} name={name("arrivalTime")} label={t("form.arrivalTime")} type="time" />
        <SelectField
          control={control}
          name={name("arrivalDays")}
          label={t("form.arrivalDays")}
          options={ARRIVAL_DAYS.map((value) => ({ value, label: t(`form.days.${DAY_NAME[value]}`) }))}
          emptyLabel={t("form.proposed", { value: t(`form.days.${proposedArrivalDays(leg) === 1 ? "next" : "same"}`) })}
        />
        <TextField
          control={control}
          name={name("airline")}
          label={t("form.airline")}
          list={lists.airlines}
          autoComplete="off"
          className="md:col-span-2"
        />
        <TextField control={control} name={name("number")} label={t("form.number")} dir="ltr" autoComplete="off" className="md:col-span-2" />
      </div>
    </div>
  );
}
