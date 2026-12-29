import { z } from "zod";
import type { FlightLegs, UmrahPackage } from "@/lib/api/types";
import { GENDERS, PACKAGE_STATUSES, PAYMENT_METHODS, PILGRIM_KINDS, ROOM_TYPES, STAY_CITIES, STAY_MEALS } from "@/lib/api/values";
import { tr } from "@/lib/i18n/browser";
import { tripOf } from "@/lib/umrah/flight";
import { stayProblems, type StayDates } from "@/lib/umrah/offer";
import { isSeason, proposedSeason } from "@/lib/umrah/season";
import { HOTEL_COST, KIND_PRICE, ROOM_PRICE } from "@/lib/umrah/travellers";
import { amountText, optionalDate, optionalPastDate, optionalPhone, optionalText, requiredText, wholeText, type FieldLabel } from "./fields";
import { usableDay } from "./typed";

/** The API's limits (backend: umrah.dto.ts). */
const MAX_CAPACITY = 10_000;
const MAX_GROUP_SIZE = 50;
export const MAX_STAYS = 10;
const STAY_NIGHTS = { min: 1, max: 90 };
const STAY_DISTANCE = { min: 0, max: 50_000 };

const ROOM_PRICES = Object.values(ROOM_PRICE);
const PRICE_FIELDS = [...ROOM_PRICES, ...Object.values(KIND_PRICE)];
/** Sent only by those who may see them (the 'profit.view' right). */
const COST_FIELDS = ["costFlight", "costFlightInfant", "costVisa", ...Object.values(HOTEL_COST)] as const;
const MONEY_FIELDS = [...PRICE_FIELDS, ...COST_FIELDS];
export type PackageMoneyField = (typeof MONEY_FIELDS)[number];

/** One entry per field, typed: Object.fromEntries forgets the names. */
const each = <K extends string, V>(fields: readonly K[], valueOf: (field: K) => V) =>
  Object.fromEntries(fields.map((field) => [field, valueOf(field)])) as Record<K, V>;

const price = (label: FieldLabel) => amountText(label, { optional: true });

const staySchema = z
  .object({
    /** The stored stay; "" for a new one. */
    id: z.string(),
    city: z.enum(STAY_CITIES),
    otherCity: optionalText(100),
    hotel: optionalText(200),
    arrival: optionalDate,
    nights: wholeText(STAY_NIGHTS, () => tr("umrah.rules.nights"), { optional: true }),
    distance: wholeText(STAY_DISTANCE, () => tr("umrah.rules.distance"), { optional: true }),
    meals: z.enum(["", ...STAY_MEALS]),
  })
  .refine((v) => v.city !== "other" || v.otherCity !== "", {
    path: ["otherCity"],
    error: () => tr("validation.required", { label: tr("umrah.rules.otherCity") }),
  });
export type StayFormValues = z.input<typeof staySchema>;

export const emptyStay: StayFormValues = { id: "", city: "makkah", otherCity: "", hotel: "", arrival: "", nights: "", distance: "", meals: "" };

/** The dates of a stay being typed. */
export const stayDates = ({ arrival, nights }: Pick<StayFormValues, "arrival" | "nights">): StayDates => ({
  arrival: usableDay(arrival),
  nights: Number(nights) || null,
});

/** The package form; mirrors the API's CreatePackageDto. A draft may be incomplete; a package on sale may not. */
export const packageSchema = z
  .object({
    name: requiredText(() => tr("umrah.form.name"), { max: 200 }),
    status: z.enum(PACKAGE_STATUSES),
    guideName: optionalText(200),
    guidePhone: optionalPhone,
    guidePhoneSaudi: optionalPhone,
    /** The flight it travels on; "" when the trip is typed. The trip fields below then hold the flight's (tripFields). */
    flightId: z.string(),
    airline: optionalText(200),
    departure: optionalDate,
    departureTime: z.string(),
    departurePort: optionalText(200),
    returnDate: optionalDate,
    returnTime: z.string(),
    arrivalPort: optionalText(200),
    /** "" follows the departure date. */
    season: z.string(),
    stays: z.array(staySchema),
    capacity: z
      .string()
      .trim()
      .regex(/^\d+$/, { error: () => tr("umrah.rules.capacityWhole") })
      .refine((v) => Number(v) >= 1, { error: () => tr("umrah.rules.capacityMin") })
      .refine((v) => Number(v) <= MAX_CAPACITY, { error: () => tr("umrah.rules.capacityMax") }),
    ...each(MONEY_FIELDS, (field) => price(() => tr(`umrah.rules.${field}`))),
  })
  .refine((v) => !v.departure || !v.returnDate || v.returnDate >= v.departure, {
    path: ["returnDate"],
    error: () => tr("umrah.rules.returnBefore"),
  })
  .refine((v) => isSeason(proposedSeason(v.departure)), { path: ["departure"], error: () => tr("umrah.rules.departureYear") })
  .superRefine((v, ctx) => {
    for (const { index, problem } of stayProblems(v, v.stays.map(stayDates))) {
      ctx.addIssue({ code: "custom", path: ["stays", index, "arrival"], message: tr(`umrah.rules.${problem}`) });
    }
  })
  .refine((v) => v.status !== "open" || v.departure !== "", { path: ["departure"], error: () => tr("umrah.rules.openDeparture") })
  .refine((v) => v.status !== "open" || ROOM_PRICES.some((field) => Number(v[field]) > 0), {
    path: ["priceQuad"],
    error: () => tr("umrah.rules.openPrice"),
  });

export type PackageFormValues = z.input<typeof packageSchema>;

export const emptyPackage: PackageFormValues = {
  name: "",
  status: "draft",
  guideName: "",
  guidePhone: "",
  guidePhoneSaudi: "",
  flightId: "",
  airline: "",
  departure: "",
  departureTime: "",
  departurePort: "",
  returnDate: "",
  returnTime: "",
  arrivalPort: "",
  season: "",
  stays: [],
  capacity: "50",
  ...each(MONEY_FIELDS, () => ""),
};

/** What choosing a flight writes in the form. */
export const tripFields = (flight: FlightLegs) => tripOf(flight) satisfies Partial<PackageFormValues>;

/** 0 and null both mean "not set". */
const amountInput = (value: number | null | undefined) => (value ? String(value) : "");

export function toPackageFormValues(pkg: UmrahPackage): PackageFormValues {
  return {
    name: pkg.name,
    status: pkg.status,
    guideName: pkg.guideName ?? "",
    guidePhone: pkg.guidePhone ?? "",
    guidePhoneSaudi: pkg.guidePhoneSaudi ?? "",
    flightId: pkg.flightId ?? "",
    airline: pkg.airline ?? "",
    departure: pkg.departure ?? "",
    departureTime: pkg.departureTime ?? "",
    departurePort: pkg.departurePort ?? "",
    returnDate: pkg.returnDate ?? "",
    returnTime: pkg.returnTime ?? "",
    arrivalPort: pkg.arrivalPort ?? "",
    season: pkg.season === proposedSeason(pkg.departure) ? "" : String(pkg.season),
    stays: pkg.stays.map((stay) => ({
      id: stay.id,
      city: stay.city,
      otherCity: stay.otherCity ?? "",
      hotel: stay.hotel ?? "",
      arrival: stay.arrival ?? "",
      nights: stay.nights === null ? "" : String(stay.nights),
      distance: stay.distance === null ? "" : String(stay.distance),
      meals: stay.meals ?? "",
    })),
    capacity: String(pkg.capacity),
    ...each(MONEY_FIELDS, (field) => amountInput(pkg[field])),
  };
}

/** One trip: its flight, dates and season decide each other. */
export const TOGETHER = [
  ["flightId", "airline", "departure", "departureTime", "departurePort", "returnDate", "returnTime", "arrivalPort", "season"],
] as const;

/**
 * The request body: the API turns "" into null; an emptied price is sent as 0,
 * which clears it. Without `withCosts` (the 'profit.view' right) the costs are
 * not sent (JSON leaves undefined out), so the stored ones stay.
 */
export const toPackagePayload = (values: PackageFormValues, withCosts = true) => ({
  ...values,
  season: Number(values.season) || proposedSeason(values.departure),
  capacity: Number(values.capacity),
  ...each(PRICE_FIELDS, (field) => Number(values[field])),
  ...each(COST_FIELDS, (field) => (withCosts ? Number(values[field]) : undefined)),
});

/** The booking form: one payer, the travellers with their room and price, and what is paid now. */
export const umrahBookingSchema = z
  .object({
    customerId: z.string().min(1, { error: () => tr("umrah.rules.payer") }),
    customerName: z.string(),
    pilgrims: z
      .array(
        z.object({
          customerId: z.string(),
          name: z.string(),
          /** Full years on the return date; null without a birth date. Shown, not sent. */
          age: z.number().nullable(),
          kind: z.enum(PILGRIM_KINDS),
          /** Kept, but without effect, for those who take no bed. */
          roomType: z.enum(ROOM_TYPES),
          price: amountText(() => tr("umrah.rules.price")),
        }),
      )
      .min(1, { error: () => tr("umrah.rules.onePilgrim") })
      .max(MAX_GROUP_SIZE, { error: () => tr("umrah.rules.tooMany", { max: String(MAX_GROUP_SIZE) }) }),
    paidAmount: amountText(() => tr("umrah.rules.paid"), { optional: true }),
    paymentMethod: z.enum(PAYMENT_METHODS),
    notes: optionalText(5000),
  })
  .refine((v) => !(Number(v.paidAmount) > sumPrices(v.pilgrims)), {
    path: ["paidAmount"],
    error: () => tr("umrah.rules.paidTooMuch"),
  });

export type UmrahBookingFormValues = z.input<typeof umrahBookingSchema>;

/** Adds typed prices in centimes, so 0.1 + 0.2 stays exact. Text that is not a number counts as 0. */
export const sumPrices = (pilgrims: ReadonlyArray<{ price: string }>) =>
  pilgrims.reduce((sum, p) => sum + (Math.round(Number(p.price) * 100) || 0), 0) / 100;

export const toUmrahBookingPayload = ({ customerId, pilgrims, paidAmount, paymentMethod, notes }: z.output<typeof umrahBookingSchema>) => ({
  customerId,
  // The price shown is always sent: it is what the customer was told, even if the package changed meanwhile.
  pilgrims: pilgrims.map((p) => ({ customerId: p.customerId, kind: p.kind, roomType: p.roomType, price: Number(p.price) })),
  paidAmount: Number(paidAmount),
  paymentMethod,
  notes,
});

/** A customer file created while booking; the rest is completed later on the customers page. */
export const quickCustomerSchema = z.object({
  name: requiredText(() => tr("umrah.rules.fullName"), { max: 200 }),
  phone: optionalPhone,
  passport: optionalText(30),
  passportExpiry: optionalDate,
  dateOfBirth: optionalPastDate,
  /** "" when it is not known. */
  gender: z.enum(["", ...GENDERS]),
  familyRelation: z.string(),
});
export type QuickCustomerValues = z.input<typeof quickCustomerSchema>;
