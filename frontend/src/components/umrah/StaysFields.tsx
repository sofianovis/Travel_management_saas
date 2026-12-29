"use client";

import { useEffect, useId } from "react";
import { useFieldArray, useFormState, useWatch, type Control, type UseFormSetValue, type UseFormTrigger } from "react-hook-form";
import { ArrowUp, CalendarCheck, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "use-intl";
import { SelectField } from "@/components/form/SelectField";
import { TextField } from "@/components/form/TextField";
import { Button } from "@/components/ui/button";
import { FieldLegend, FieldSet } from "@/components/ui/field";
import { useHotels } from "@/lib/api/queries";
import type { StayCity } from "@/lib/api/types";
import { STAY_CITIES, STAY_MEALS } from "@/lib/api/values";
import { MAX_STAYS, emptyStay, stayDates, type PackageFormValues, type StayFormValues } from "@/lib/forms/umrah";
import { usableDay } from "@/lib/forms/typed";
import { isolatedDay } from "@/lib/format";
import { useOptions } from "@/lib/i18n/use-options";
import { chainedArrivals, hasHaram, hotelNights, stayEnd, tripDays } from "@/lib/umrah/offer";

/** The platform's hotels carry their city as it was typed, in Arabic or in French. */
const TYPED_CITY: Record<StayCity, RegExp | null> = {
  makkah: /مكة|mecque|makkah/i,
  madinah: /المدينة|m[eé]dine|madinah/i,
  jeddah: /جدة|dj?edda/i,
  other: null,
};

type FormProps = {
  control: Control<PackageFormValues>;
  setValue: UseFormSetValue<PackageFormValues>;
  trigger: UseFormTrigger<PackageFormValues>;
};

/** The hotel stays of a programme, in the order of the trip. `landing`: the day its flight lands, when the first hotel starts; "" when it is not known. */
export function StaysFields({ control, setValue, trigger, landing }: FormProps & { landing: string }) {
  const t = useTranslations("umrah.form");
  // The stays have an `id` of their own, so the list uses another name for its keys.
  const { fields, append, remove, move } = useFieldArray({ control, name: "stays", keyName: "key" });
  const [stays, typedDeparture, typedReturn] = useWatch({ control, name: ["stays", "departure", "returnDate"] });
  const [departure, returnDate] = [usableDay(typedDeparture), usableDay(typedReturn)];
  const { isSubmitted } = useFormState({ control });

  // One date corrected can settle the stays around it: after a refusal they are all checked again.
  useEffect(() => {
    if (isSubmitted) void trigger("stays");
  }, [isSubmitted, trigger, stays, departure, returnDate]);

  const start = landing || departure;
  const dates = stays.map(stayDates);
  const nights = hotelNights(dates);
  const days = tripDays({ departure, returnDate });

  const add = () => {
    const missing = (["makkah", "madinah"] as const).find((city) => !stays.some((stay) => stay.city === city));
    const last = dates.at(-1);
    append({ ...emptyStay, city: missing ?? "makkah", arrival: last ? stayEnd(last) : start });
  };
  const chain = () =>
    chainedArrivals(start, dates).forEach((arrival, index) =>
      setValue(`stays.${index}.arrival`, arrival, { shouldDirty: true, shouldValidate: true }),
    );

  return (
    <FieldSet>
      <FieldLegend>{t("hotels")}</FieldLegend>
      <p className="text-xs text-muted-foreground">{t("hotelsHelp")}</p>
      {fields.map((field, index) => (
        <StayRow
          key={field.key}
          control={control}
          index={index}
          stay={stays[index] ?? field}
          onRemove={() => remove(index)}
          onMoveUp={index > 0 ? () => move(index, index - 1) : undefined}
        />
      ))}
      <div className="flex flex-wrap items-center gap-3">
        {fields.length < MAX_STAYS && (
          <Button type="button" variant="outline" size="sm" onClick={add}>
            <Plus aria-hidden /> {t("addStay")}
          </Button>
        )}
        {fields.length > 0 && (start || dates[0]?.arrival) && (
          <Button type="button" variant="outline" size="sm" onClick={chain} title={t("chainHelp")}>
            <CalendarCheck aria-hidden /> {t("chain")}
          </Button>
        )}
        {nights !== null && days !== null && <p className="text-xs text-muted-foreground">{t("nightsTotal", { hotels: nights, trip: days - 1 })}</p>}
      </div>
    </FieldSet>
  );
}

function StayRow({
  control,
  index,
  stay,
  onRemove,
  onMoveUp,
}: {
  control: Control<PackageFormValues>;
  index: number;
  stay: StayFormValues;
  onRemove: () => void;
  onMoveUp?: () => void;
}) {
  const t = useTranslations("umrah.form");
  const options = useOptions();
  const { data: hotels = [] } = useHotels();
  const listId = useId();
  const number = String(index + 1);
  const typed = TYPED_CITY[stay.city];
  // Suggestions only: an agency can type a hotel the platform does not list.
  const names = typed ? [...new Set(hotels.filter((hotel) => typed.test(hotel.city)).map((hotel) => hotel.name))] : [];
  const checkOut = stayEnd(stayDates(stay));

  return (
    <div role="group" aria-label={t("stay", { number })} className="rounded-xl border bg-muted/30 p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-sm font-bold">{t("stay", { number })}</p>
        <div className="flex gap-1">
          {onMoveUp && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onMoveUp}
              aria-label={t("moveUp", { number })}
              title={t("moveUp", { number })}
            >
              <ArrowUp aria-hidden />
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onRemove}
            aria-label={t("removeStay", { number })}
            title={t("removeStay", { number })}
            className="hover:bg-red-50 hover:text-red-600"
          >
            <Trash2 aria-hidden />
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <SelectField control={control} name={`stays.${index}.city`} label={t("city")} options={options("stayCity", STAY_CITIES)} />
        {stay.city === "other" && <TextField control={control} name={`stays.${index}.otherCity`} required label={t("otherCity")} />}
        <TextField
          control={control}
          name={`stays.${index}.hotel`}
          label={t("hotel")}
          list={names.length > 0 ? listId : undefined}
          autoComplete="off"
          className={stay.city === "other" ? undefined : "md:col-span-2"}
        />
        <SelectField
          control={control}
          name={`stays.${index}.meals`}
          label={t("meals")}
          options={options("stayMeals", STAY_MEALS)}
          emptyLabel={t("unset")}
        />
        <TextField control={control} name={`stays.${index}.arrival`} label={t("arrival")} type="date" />
        <TextField
          control={control}
          name={`stays.${index}.nights`}
          label={t("nights")}
          inputMode="numeric"
          dir="ltr"
          autoComplete="off"
          description={checkOut && t("checkOut", { date: isolatedDay(checkOut) })}
        />
        {hasHaram(stay.city) && (
          <TextField
            control={control}
            name={`stays.${index}.distance`}
            label={t("distance")}
            inputMode="numeric"
            dir="ltr"
            autoComplete="off"
            className="md:col-span-2"
          />
        )}
      </div>
      <datalist id={listId}>
        {names.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
    </div>
  );
}
