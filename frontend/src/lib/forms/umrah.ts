import { z } from "zod";
import type { RoomType, UmrahPackage } from "@/lib/api/types";
import { PACKAGE_STATUSES, PAYMENT_METHODS, ROOM_TYPES } from "@/lib/api/values";
import { tr } from "@/lib/i18n/browser";
import { amountText, optionalDate, optionalPhone, optionalText, requiredText, type FieldLabel } from "./fields";

/** The API's limits (backend: umrah.dto.ts). */
const MAX_CAPACITY = 10_000;
const MAX_GROUP_SIZE = 50;

/** The package's price per person for a room type; null when it sells no such room (0 counts as none). */
export const packagePrice = (pkg: Pick<UmrahPackage, "priceQuad" | "priceTriple" | "priceDouble">, room: RoomType): number | null =>
  ({ quad: pkg.priceQuad, triple: pkg.priceTriple, double: pkg.priceDouble })[room] || null;

const price = (label: FieldLabel) => amountText(label, { optional: true });

/** The package form; mirrors the API's CreatePackageDto. A draft may be incomplete; a package on sale may not. */
export const packageSchema = z
  .object({
    name: requiredText(() => tr("umrah.form.name"), { max: 200 }),
    status: z.enum(PACKAGE_STATUSES),
    guideName: optionalText(200),
    flight: optionalText(200),
    departure: optionalDate,
    departureTime: z.string(),
    departurePort: optionalText(200),
    returnDate: optionalDate,
    returnTime: z.string(),
    arrivalPort: optionalText(200),
    makkahHotel: optionalText(200),
    madinahHotel: optionalText(200),
    capacity: z
      .string()
      .trim()
      .regex(/^\d+$/, { error: () => tr("umrah.rules.capacityWhole") })
      .refine((v) => Number(v) >= 1, { error: () => tr("umrah.rules.capacityMin") })
      .refine((v) => Number(v) <= MAX_CAPACITY, { error: () => tr("umrah.rules.capacityMax") }),
    priceQuad: price(() => tr("umrah.rules.priceQuad")),
    priceTriple: price(() => tr("umrah.rules.priceTriple")),
    priceDouble: price(() => tr("umrah.rules.priceDouble")),
    costFlight: price(() => tr("umrah.rules.costFlight")),
    costHotel: price(() => tr("umrah.rules.costHotel")),
    costVisa: price(() => tr("umrah.rules.costVisa")),
  })
  .refine((v) => !v.departure || !v.returnDate || v.returnDate >= v.departure, {
    path: ["returnDate"],
    error: () => tr("umrah.rules.returnBefore"),
  })
  .refine((v) => v.status !== "open" || v.departure !== "", { path: ["departure"], error: () => tr("umrah.rules.openDeparture") })
  .refine((v) => v.status !== "open" || [v.priceQuad, v.priceTriple, v.priceDouble].some((p) => Number(p) > 0), {
    path: ["priceQuad"],
    error: () => tr("umrah.rules.openPrice"),
  });

export type PackageFormValues = z.input<typeof packageSchema>;

export const emptyPackage: PackageFormValues = {
  name: "",
  status: "draft",
  guideName: "",
  flight: "",
  departure: "",
  departureTime: "",
  departurePort: "",
  returnDate: "",
  returnTime: "",
  arrivalPort: "",
  makkahHotel: "",
  madinahHotel: "",
  capacity: "50",
  priceQuad: "",
  priceTriple: "",
  priceDouble: "",
  costFlight: "",
  costHotel: "",
  costVisa: "",
};

/** 0 and null both mean "not set". */
const amountInput = (value: number | null | undefined) => (value ? String(value) : "");

export function toPackageFormValues(pkg: UmrahPackage): PackageFormValues {
  return {
    name: pkg.name,
    status: pkg.status,
    guideName: pkg.guideName ?? "",
    flight: pkg.flight ?? "",
    departure: pkg.departure ?? "",
    departureTime: pkg.departureTime ?? "",
    departurePort: pkg.departurePort ?? "",
    returnDate: pkg.returnDate ?? "",
    returnTime: pkg.returnTime ?? "",
    arrivalPort: pkg.arrivalPort ?? "",
    makkahHotel: pkg.makkahHotel ?? "",
    madinahHotel: pkg.madinahHotel ?? "",
    capacity: String(pkg.capacity),
    priceQuad: amountInput(pkg.priceQuad),
    priceTriple: amountInput(pkg.priceTriple),
    priceDouble: amountInput(pkg.priceDouble),
    costFlight: amountInput(pkg.costFlight),
    costHotel: amountInput(pkg.costHotel),
    costVisa: amountInput(pkg.costVisa),
  };
}

/** The request body: the API turns "" into null; an emptied price is sent as 0, which clears it. */
/** The request body. Without `withCosts` (the 'profit.view' right) the costs are not sent, so the stored ones stay. */
export const toPackagePayload = ({ costFlight, costHotel, costVisa, ...values }: z.output<typeof packageSchema>, withCosts = true) => ({
  ...values,
  capacity: Number(values.capacity),
  priceQuad: Number(values.priceQuad),
  priceTriple: Number(values.priceTriple),
  priceDouble: Number(values.priceDouble),
  ...(withCosts ? { costFlight: Number(costFlight), costHotel: Number(costHotel), costVisa: Number(costVisa) } : {}),
});

/** The booking form: one payer, the travellers with their room and price, and what is paid now. */
export const umrahBookingSchema = z
  .object({
    customerId: z.string().min(1, { error: () => tr("umrah.rules.payer") }),
    customerName: z.string(),
    pilgrims: z
      .array(z.object({ customerId: z.string(), name: z.string(), roomType: z.enum(ROOM_TYPES), price: amountText(() => tr("umrah.rules.price")) }))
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
  pilgrims: pilgrims.map((p) => ({ customerId: p.customerId, roomType: p.roomType, price: Number(p.price) })),
  paidAmount: Number(paidAmount),
  paymentMethod,
  notes,
});

/** A customer file created while booking; the rest is completed later on the customers page. */
export const quickCustomerSchema = z.object({
  name: requiredText(() => tr("umrah.rules.fullName"), { max: 200 }),
  phone: optionalPhone,
  passport: optionalText(30),
  dateOfBirth: optionalDate,
  familyRelation: z.string(),
});
export type QuickCustomerValues = z.input<typeof quickCustomerSchema>;
