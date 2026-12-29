"use client";

import { useState } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle, Loader2, Plus, ScanLine, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";
import { CashNotice } from "@/components/payments/CashNotice";
import { PaymentSaved } from "@/components/payments/PaymentSaved";
import { QuickCustomer } from "@/components/customers/QuickCustomer";
import { ReadFailed } from "@/components/data/ReadFailed";
import { CustomerPicker } from "@/components/form/CustomerPicker";
import { SelectField } from "@/components/form/SelectField";
import { TextField } from "@/components/form/TextField";
import { useCan } from "@/components/shell/SessionContext";
import { Button } from "@/components/ui/button";
import { Dialog, DialogCancel, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldError, FieldGroup, FieldLegend, FieldSet } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useTyped } from "@/components/ui/window-guard";
import { useAgencySettings, useApiAction, useCustomerSummary, useUmrahPackage } from "@/lib/api/queries";
import type { Customer, PilgrimKind, RoomType, UmrahBooking, UmrahPackageDetail, WithReceipt } from "@/lib/api/types";
import { PAYMENT_METHODS, PILGRIM_KINDS, ROOM_TYPES } from "@/lib/api/values";
import { familyMembersOf } from "@/lib/family";
import { BLACKLIST_TAG } from "@/lib/forms/customer";
import { sumPrices, toUmrahBookingPayload, umrahBookingSchema, type UmrahBookingFormValues } from "@/lib/forms/umrah";
import { businessToday, subtractMoney } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { useOptions } from "@/lib/i18n/use-options";
import { useRoomLabel } from "@/lib/i18n/use-room-label";
import { useStoredLabels } from "@/lib/i18n/use-stored-labels";
import {
  ageDay,
  ageOn,
  DEFAULT_CHILD_AGE_LIMIT,
  INFANT_AGE_LIMIT,
  packagePrice,
  proposedKind,
  takesBed,
  takesSeat,
  type Traveller,
} from "@/lib/umrah/travellers";
import { propose, readRows, type PaymentRow } from "@/lib/umrah/instalments";
import { balanceDate, depositFor } from "@/lib/umrah/terms";
import { cn } from "cn";
import { BookingPlan } from "./BookingPlan";
import { FamilyPhotosDialog } from "./FamilyPhotosDialog";
import { UMRAH_KEYS } from "./umrah-utils";
import type { Family } from "./use-family-photos";

type SavedBooking = UmrahBooking & WithReceipt;

/** Books places on a package for a payer and their travellers, with the first payment and its receipt. */
export function UmrahBookingDialog({ packageId, onClose }: { packageId: string | null; onClose: () => void }) {
  const [saved, setSaved] = useState<SavedBooking | null>(null);
  const close = () => {
    onClose();
    setSaved(null);
  };
  return (
    <Dialog open={packageId !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent
        // Escape closes the customer suggestions first, then the dialog.
        onEscapeKeyDown={(e) => {
          if (document.activeElement?.getAttribute("aria-expanded") === "true") e.preventDefault();
        }}
        className={saved ? "sm:max-w-md" : "flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl"}
      >
        {packageId &&
          (saved?.receipt ? (
            <PaymentSaved booked receipt={saved.receipt} customerName={saved.customer.name} phone={saved.customer.phone} onClose={close} />
          ) : (
            <Loader key={packageId} packageId={packageId} onDone={close} onPaid={setSaved} />
          ))}
      </DialogContent>
    </Dialog>
  );
}

/** The package with its pilgrims (the form needs to know who is already on the trip) and the agency's age limit of a child. */
type FormProps = {
  onDone: () => void;
  /** Saved with a payment: its receipt is offered. */
  onPaid: (booking: SavedBooking) => void;
};

function Loader({ packageId, ...done }: { packageId: string } & FormProps) {
  const t = useTranslations("umrah.booking");
  const common = useTranslations("common.reading");
  const { data: pkg, error: noPackage } = useUmrahPackage(packageId);
  const { data: settings, error: noSettings } = useAgencySettings();
  if (pkg && settings) return <BookingForm pkg={pkg} childAgeLimit={settings.childAgeLimit ?? DEFAULT_CHILD_AGE_LIMIT} {...done} />;
  const error = noPackage ?? noSettings;
  return (
    <div className="space-y-4 p-6">
      <DialogTitle>{t("new")}</DialogTitle>
      <DialogDescription className="sr-only">{t("loading")}</DialogDescription>
      {error ? <ReadFailed error={error}>{common("noData")}</ReadFailed> : <Skeleton className="h-40 w-full" />}
    </div>
  );
}

type Person = Pick<Customer, "id" | "name" | "tags" | "dateOfBirth" | "familyId">;

function BookingForm({ pkg, childAgeLimit, onDone, onPaid }: { pkg: UmrahPackageDetail; childAgeLimit: number } & FormProps) {
  const t = useTranslations("umrah.booking");
  const terms = useTranslations("umrahTerms.booking");
  const photos = useTranslations("umrah.familyPhotos");
  const payments = useTranslations("payments");
  const money = useMoney();
  const options = useOptions();
  const stored = useStoredLabels();
  const run = useApiAction();
  const can = useCan();
  const { data: everyone = [] } = useCustomerSummary();
  const seats = pkg.freeSeats;
  const onTrip = new Set(pkg.pilgrims.map((p) => p.customerId));
  // New travellers start in the first room type the package sells.
  const defaultRoom: RoomType = ROOM_TYPES.find((roomType) => packagePrice(pkg, { kind: "adult", roomType }) !== null) ?? "quad";
  const priceText = (traveller: Traveller) => String(packagePrice(pkg, traveller) ?? "");

  const { control, handleSubmit, setValue, formState } = useForm<UmrahBookingFormValues>({
    resolver: zodResolver(umrahBookingSchema),
    defaultValues: { customerId: "", customerName: "", pilgrims: [], paidAmount: "", paymentMethod: "Cash", notes: "" },
    mode: "onTouched",
  });
  const { fields, append, remove } = useFieldArray({ control, name: "pilgrims" });
  const [customerId, customerName, pilgrims, paidAmount, method] = useWatch({
    control,
    name: ["customerId", "customerName", "pilgrims", "paidAmount", "paymentMethod"],
  });
  const total = sumPrices(pilgrims);
  const tooMany = pilgrims.filter((p) => takesSeat(p.kind)).length > seats;
  const deposit = depositFor(
    pkg.terms,
    pilgrims.map((p) => Number(p.price) || 0),
  );
  const paidNow = Number(paidAmount) || 0;
  const belowDeposit = paidNow < deposit;
  // The API refuses it too.
  const depositRefused = belowDeposit && !can("deposit.waive");

  // How the rest will be paid: as the terms propose, until staff type other dates.
  const today = businessToday();
  const balance = balanceDate(pkg.terms?.balanceDays ?? null, pkg.departure);
  const balanceNow = balance !== "" && balance <= today;
  const lastDay = balance ? (balanceNow ? today : balance) : (pkg.departure ?? "");
  const rules = { left: subtractMoney(total, paidNow), today, lastDay, agreed: [], mayExtend: can("payment.extend") };
  const missing = Math.max(subtractMoney(deposit, paidNow), 0);
  const proposed = propose({ left: rules.left, now: missing, count: pkg.terms?.payments ?? 1, from: today, until: balance && lastDay });
  const [typedPlan, setTypedPlan] = useState<PaymentRow[] | null>(null);
  const [planChecked, setPlanChecked] = useState(false);
  useTyped(formState.isDirty || typedPlan !== null, formState.isSubmitting);

  const [travellerName, setTravellerName] = useState("");
  /** The quick file being typed: for the payer, or for a traveller. */
  const [creating, setCreating] = useState<"payer" | "traveller" | null>(null);
  const [quickTyped, setQuickTyped] = useState(false);
  const [readingFamily, setReadingFamily] = useState(false);

  /** The payer as chosen: a file just created is not in the list of everyone yet. */
  const [chosenPayer, setChosenPayer] = useState<Person | null>(null);
  const payer = everyone.find((c) => c.id === customerId) ?? (chosenPayer?.id === customerId ? chosenPayer : null);
  const chosen = new Set(pilgrims.map((p) => p.customerId));
  const relatives = payer ? familyMembersOf(payer, everyone).filter((c) => !chosen.has(c.id) && !onTrip.has(c.id)) : [];

  /** The API refuses these too; saying so now saves filling in the rest. */
  const refusal = (person: Person, travelling: boolean): string | null => {
    if (person.tags.includes(BLACKLIST_TAG)) return t("blacklisted", { name: person.name });
    if (travelling && onTrip.has(person.id)) return t("onTrip", { name: person.name });
    if (travelling && chosen.has(person.id)) return t("alreadyAdded", { name: person.name });
    return null;
  };

  const addTraveller = (person: Person) => {
    const reason = refusal(person, true);
    if (reason) return void toast.warning(reason);
    const age = ageOn(person.dateOfBirth, ageDay(pkg, businessToday()));
    const traveller = { kind: proposedKind(age, childAgeLimit, pkg), roomType: defaultRoom };
    append({ customerId: person.id, name: person.name, age, ...traveller, price: priceText(traveller) }, { shouldFocus: false });
  };

  /** Another kind or room comes with its own price; staff can then agree another one. */
  const change = (index: number, next: Partial<Traveller>) => {
    const { kind, roomType, price } = pilgrims[index];
    const traveller = { kind, roomType, ...next };
    if (next.kind) setValue(`pilgrims.${index}.kind`, next.kind, { shouldDirty: true });
    if (next.roomType) setValue(`pilgrims.${index}.roomType`, next.roomType, { shouldDirty: true });
    // A child pays the same in every room: a price agreed for them stays.
    const sameList = packagePrice(pkg, traveller) === packagePrice(pkg, { kind, roomType }) && traveller.kind === kind;
    if (!sameList || price === "") {
      setValue(`pilgrims.${index}.price`, priceText(traveller), { shouldDirty: true, shouldValidate: formState.isSubmitted });
    }
  };

  const payNow = (amount: number) => setValue("paidAmount", String(amount), { shouldDirty: true, shouldValidate: true });

  const choosePayer = (person: Person) => {
    const reason = refusal(person, false);
    if (reason) return void toast.warning(reason);
    setChosenPayer(person);
    setValue("customerId", person.id, { shouldDirty: true, shouldValidate: true });
    setValue("customerName", person.name, { shouldDirty: true });
    // Most payers travel too; staff can remove them from the list.
    if (refusal(person, true) === null) addTraveller(person);
  };

  /** The people of the passport photos, their files saved: those already in the booking stay as they are. */
  const addFamily = ({ people, payer: pays }: Family) => {
    setReadingFamily(false);
    if (pays) choosePayer(pays);
    const added = new Set([...chosen, pays?.id]);
    for (const person of people) {
      if (added.has(person.id)) continue;
      added.add(person.id);
      addTraveller(person);
    }
  };

  const onSubmit = handleSubmit(async (values) => {
    // The person being typed would be left out of the booking, and lost.
    if (quickTyped) return void toast.warning(t("finishQuick"));
    const plan = typedPlan && rules.left > 0 ? readRows(typedPlan, rules) : null;
    if (plan && !plan.valid) return setPlanChecked(true);
    // Left out, the API proposes the dates shown here.
    const body = { ...toUmrahBookingPayload(values), instalments: plan?.lines };
    const result = await run((save) => save.post<SavedBooking>(`/umrah/${pkg.id}/bookings`, body), {
      invalidate: UMRAH_KEYS,
      fallback: t("saveFailed"),
    });
    if (result.ok && result.data.receipt) return onPaid(result.data);
    if (result.ok) toast.success(t("saved", { reference: result.data.reference }));
    if (result.over) onDone();
  });

  return (
    <>
      <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
        <DialogHeader className="shrink-0 border-b bg-muted/50 p-6 pe-12">
          <DialogTitle className="text-xl font-bold">{t("title", { name: pkg.name })}</DialogTitle>
          <DialogDescription className="text-xs">{t("description", { seats })}</DialogDescription>
        </DialogHeader>

        <div className="relative min-h-0 flex-1 overflow-y-auto p-6">
          <FieldGroup>
            {seats === 0 && <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{t("infantsOnly")}</p>}
            <Button
              type="button"
              variant="outline"
              className="h-auto min-h-10 justify-start gap-3 py-2 text-start whitespace-normal"
              disabled={creating !== null}
              onClick={() => setReadingFamily(true)}
            >
              <ScanLine aria-hidden className="shrink-0" />
              <span>
                <span className="block font-bold">{photos("open")}</span>
                <span className="block text-xs font-normal text-muted-foreground">{photos("openHint")}</span>
              </span>
            </Button>
            <FieldSet>
              <FieldLegend>{t("payer")}</FieldLegend>
              {creating === "payer" ? (
                <QuickCustomer
                  onTyped={setQuickTyped}
                  payer={null}
                  onCancel={() => setCreating(null)}
                  onCreated={(customer) => {
                    setCreating(null);
                    choosePayer(customer);
                  }}
                />
              ) : (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                  <div className="flex-1">
                    <CustomerPicker
                      required
                      label={t("customer")}
                      name={customerName}
                      linked={customerId !== ""}
                      error={formState.errors.customerId}
                      hint={t("payerHint")}
                      linkedHint={t("payerLinked")}
                      onNameChange={(name) => setValue("customerName", name, { shouldDirty: true })}
                      onPick={choosePayer}
                      onUnlink={() => {
                        setValue("customerId", "", { shouldDirty: true });
                        setValue("customerName", "", { shouldDirty: true });
                      }}
                    />
                  </div>
                  {customerId === "" && (
                    <Button type="button" variant="outline" className="h-10 sm:mt-8" onClick={() => setCreating("payer")}>
                      <UserPlus aria-hidden /> {t("newFile")}
                    </Button>
                  )}
                </div>
              )}
            </FieldSet>

            <FieldSet>
              <FieldLegend>{t("pilgrims", { count: fields.length })}</FieldLegend>
              {fields.length > 0 && (
                <ul className="divide-y rounded-xl border">
                  {fields.map((field, i) => {
                    const { kind, roomType } = pilgrims[i] ?? field;
                    return (
                      <li key={field.id} className="flex flex-wrap items-start gap-3 p-3">
                        <div className="min-w-40 flex-1 self-center">
                          <p className="font-bold">{field.name}</p>
                          <AgeNote age={field.age} kind={kind} />
                        </div>
                        <Choice
                          value={kind}
                          label={t("kindOf", { name: field.name })}
                          options={options("pilgrimKind", PILGRIM_KINDS)}
                          onChange={(next) => change(i, { kind: next })}
                          className="w-40"
                        />
                        {takesBed(kind) && (
                          <Choice
                            value={roomType}
                            label={t("roomOf", { name: field.name })}
                            options={options("roomType", ROOM_TYPES)}
                            onChange={(next) => change(i, { roomType: next })}
                            className="w-32"
                          />
                        )}
                        <PriceField control={control} index={i} name={field.name} listed={packagePrice(pkg, { kind, roomType })} />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          className="mt-1"
                          onClick={() => remove(i)}
                          aria-label={t("remove", { name: field.name })}
                        >
                          <X aria-hidden />
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              )}
              <FieldError errors={[formState.errors.pilgrims?.root ?? (formState.errors.pilgrims as { message?: string } | undefined)]} />
              {tooMany && (
                <p role="alert" className="text-sm text-destructive">
                  {t("tooMany", { seats })}
                </p>
              )}

              {relatives.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-muted-foreground">{t("family")}</span>
                  {relatives.map((c) => (
                    <Button key={c.id} type="button" variant="outline" size="sm" onClick={() => addTraveller(c)}>
                      <Plus aria-hidden /> {c.name}{" "}
                      {c.familyRelation && <span className="text-muted-foreground">({stored.relation(c.familyRelation)})</span>}
                    </Button>
                  ))}
                </div>
              )}

              {creating === "traveller" ? (
                <QuickCustomer
                  onTyped={setQuickTyped}
                  payer={payer}
                  onCancel={() => setCreating(null)}
                  onCreated={(customer) => {
                    setCreating(null);
                    addTraveller(customer);
                  }}
                />
              ) : (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                  <div className="flex-1">
                    <CustomerPicker
                      label={t("add")}
                      name={travellerName}
                      linked={false}
                      hint={t("addHint")}
                      onNameChange={setTravellerName}
                      onPick={(customer) => {
                        setTravellerName("");
                        addTraveller(customer);
                      }}
                      onUnlink={() => undefined}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-10 sm:mt-8"
                    onClick={() => setCreating("traveller")}
                    disabled={!payer}
                    title={payer ? undefined : t("payerFirst")}
                  >
                    <UserPlus aria-hidden /> {t("newFile")}
                  </Button>
                </div>
              )}
            </FieldSet>

            <FieldSet>
              <FieldLegend>{t("payment")}</FieldLegend>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="self-start rounded-lg bg-muted px-3 py-2">
                  <p className="text-xs text-muted-foreground">{t("total")}</p>
                  <p className="text-lg font-bold">{money(total)}</p>
                  {deposit > 0 && <p className="text-xs text-muted-foreground">{terms("deposit", { amount: money(deposit) })}</p>}
                </div>
                <TextField
                  control={control}
                  name="paidAmount"
                  label={t("paidNow")}
                  amount="words"
                  addon={
                    <Button type="button" variant="outline" className="h-10" onClick={() => payNow(total)}>
                      {t("fullAmount")}
                    </Button>
                  }
                />
                {Number(paidAmount) > 0 && (
                  <SelectField
                    control={control}
                    name="paymentMethod"
                    label={payments("method")}
                    options={options("paymentMethod", PAYMENT_METHODS)}
                  />
                )}
              </div>
              {paidNow > 0 && method === "Cash" && <CashNotice />}
              {belowDeposit && (
                <div className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                  <p role={depositRefused ? "alert" : undefined} className="min-w-60 flex-1">
                    {terms(depositRefused ? "refused" : "accepted")}
                  </p>
                  <Button type="button" variant="outline" size="sm" onClick={() => payNow(deposit)}>
                    {terms("fill", { amount: money(deposit) })}
                  </Button>
                </div>
              )}
              {rules.left > 0 && (
                <>
                  {balanceNow && <p className="text-xs text-muted-foreground">{terms("balanceNow")}</p>}
                  <BookingPlan proposed={proposed} rows={typedPlan} onChange={setTypedPlan} rules={rules} now={missing} checked={planChecked} />
                </>
              )}
              <TextField control={control} name="notes" label={t("notes")} />
            </FieldSet>
          </FieldGroup>
        </div>

        <DialogFooter className="m-0 shrink-0 border-t bg-card p-4">
          <DialogCancel />
          <Button type="submit" disabled={formState.isSubmitting || creating !== null || tooMany || depositRefused}>
            {formState.isSubmitting ? <Loader2 className="animate-spin" aria-hidden /> : <CheckCircle aria-hidden />}
            {t("submit")}
          </Button>
        </DialogFooter>
      </form>
      {/* Beside the form, not in it: a press of Enter there must not save the booking. */}
      <FamilyPhotosDialog open={readingFamily} payer={payer} trip={pkg} onClose={() => setReadingFamily(false)} onAdd={addFamily} />
    </>
  );
}

/** The age the proposal comes from; orange when it does not go with what was chosen. */
function AgeNote({ age, kind }: { age: number | null; kind: PilgrimKind }) {
  const t = useTranslations("umrah.booking");
  if (age === null) return kind === "adult" ? null : <p className="text-xs text-orange-700">{t("noBirth")}</p>;
  // Two by the return: airlines may ask for a seat on the way back, or for the whole trip.
  if (kind === "infant" && age >= INFANT_AGE_LIMIT) return <p className="text-xs text-orange-700">{t("infantTooOld", { age })}</p>;
  return <p className="text-xs text-muted-foreground">{t("age", { age })}</p>;
}

function Choice<T extends PilgrimKind | RoomType>({
  value,
  label,
  options,
  onChange,
  className,
}: {
  value: T;
  label: string;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T) => void;
  className: string;
}) {
  return (
    <Select value={value} onValueChange={(next) => onChange(next as T)}>
      <SelectTrigger aria-label={label} className={cn("bg-card data-[size=default]:h-10", className)}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** The agreed price, with the package's own price under it when they differ. */
function PriceField({
  control,
  index,
  name,
  listed,
}: {
  control: ReturnType<typeof useForm<UmrahBookingFormValues>>["control"];
  index: number;
  name: string;
  listed: number | null;
}) {
  const t = useTranslations("umrah.booking");
  const money = useMoney();
  const roomLabel = useRoomLabel();
  const [price, kind, roomType] = useWatch({
    control,
    name: [`pilgrims.${index}.price`, `pilgrims.${index}.kind`, `pilgrims.${index}.roomType`],
  });
  const special = listed !== null && price !== "" && Number(price) !== listed;
  return (
    <div className="w-40">
      <TextField
        control={control}
        name={`pilgrims.${index}.price`}
        label={t("priceOf", { name })}
        hideLabel
        amount="figures"
        placeholder={t("price")}
        description={
          listed === null ? t("noPrice", { room: roomLabel({ kind, roomType }) }) : special ? t("listed", { amount: money(listed) }) : undefined
        }
      />
    </div>
  );
}
