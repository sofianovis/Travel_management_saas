import { z } from "zod";
import type { RoomType, UmrahPackage } from "@/lib/api/types";
import { PACKAGE_STATUSES, PAYMENT_METHODS, ROOM_TYPES } from "@/lib/api/values";
import { amountText, optionalDate, optionalPhone, optionalText, requiredText } from "./fields";

/** The API's limits (backend: umrah.dto.ts). */
const MAX_CAPACITY = 10_000;
const MAX_GROUP_SIZE = 50;

/** The package's price per person for a room type; null when it sells no such room (0 counts as none). */
export const packagePrice = (pkg: Pick<UmrahPackage, "priceQuad" | "priceTriple" | "priceDouble">, room: RoomType): number | null =>
  ({ quad: pkg.priceQuad, triple: pkg.priceTriple, double: pkg.priceDouble })[room] || null;

const price = (label: string) => amountText(label, { optional: true });

/** The package form; mirrors the API's CreatePackageDto. A draft may be incomplete; a package on sale may not. */
export const packageSchema = z
  .object({
    name: requiredText("اسم البرنامج", { max: 200 }),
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
      .regex(/^\d+$/, "السعة يجب أن تكون عدداً صحيحاً")
      .refine((v) => Number(v) >= 1, "السعة يجب أن تكون مقعداً واحداً على الأقل")
      .refine((v) => Number(v) <= MAX_CAPACITY, "السعة كبيرة جداً"),
    priceQuad: price("سعر الغرفة الرباعية"),
    priceTriple: price("سعر الغرفة الثلاثية"),
    priceDouble: price("سعر الغرفة الثنائية"),
    costFlight: price("تكلفة الطيران"),
    costHotel: price("تكلفة الفندق"),
    costVisa: price("تكلفة التأشيرة"),
  })
  .refine((v) => !v.departure || !v.returnDate || v.returnDate >= v.departure, {
    path: ["returnDate"],
    message: "تاريخ العودة لا يمكن أن يسبق تاريخ الانطلاق",
  })
  .refine((v) => v.status !== "open" || v.departure !== "", { path: ["departure"], message: "حدد تاريخ الانطلاق قبل فتح التسجيل" })
  .refine((v) => v.status !== "open" || [v.priceQuad, v.priceTriple, v.priceDouble].some((p) => Number(p) > 0), {
    path: ["priceQuad"],
    message: "حدد سعر نوع واحد من الغرف على الأقل قبل فتح التسجيل",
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
const amountInput = (value: number | null) => (value ? String(value) : "");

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
export const toPackagePayload = (values: z.output<typeof packageSchema>) => ({
  ...values,
  capacity: Number(values.capacity),
  priceQuad: Number(values.priceQuad),
  priceTriple: Number(values.priceTriple),
  priceDouble: Number(values.priceDouble),
  costFlight: Number(values.costFlight),
  costHotel: Number(values.costHotel),
  costVisa: Number(values.costVisa),
});

/** The booking form: one payer, the travellers with their room and price, and what is paid now. */
export const umrahBookingSchema = z
  .object({
    customerId: z.string().min(1, "اختر العميل الدافع من القائمة"),
    customerName: z.string(),
    pilgrims: z
      .array(z.object({ customerId: z.string(), name: z.string(), roomType: z.enum(ROOM_TYPES), price: amountText("السعر") }))
      .min(1, "أضف معتمراً واحداً على الأقل")
      .max(MAX_GROUP_SIZE, `لا يمكن تسجيل أكثر من ${MAX_GROUP_SIZE} معتمراً في عملية واحدة`),
    paidAmount: amountText("المبلغ المدفوع", { optional: true }),
    paymentMethod: z.enum(PAYMENT_METHODS),
    notes: optionalText(5000),
  })
  .refine((v) => !(Number(v.paidAmount) > sumPrices(v.pilgrims)), {
    path: ["paidAmount"],
    message: "المبلغ المدفوع لا يمكن أن يتجاوز ثمن الحجز",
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
  name: requiredText("الاسم الكامل", { max: 200 }),
  phone: optionalPhone,
  passport: optionalText(30),
  dateOfBirth: optionalDate,
  familyRelation: z.string(),
});
export type QuickCustomerValues = z.input<typeof quickCustomerSchema>;
