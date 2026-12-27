import { z } from "zod";
import type { Customer } from "@/lib/api/types";
import { BLOOD_TYPES, CUSTOMER_TYPES, GENDERS, MENINGITIS_TYPES } from "@/lib/api/values";
import { tr } from "../i18n/browser";
import { businessToday } from "../format";
import { ageOn } from "../umrah/travellers";
import { optionalDate, optionalEmail, optionalPastDate, optionalPhone, optionalText, requiredText } from "./fields";
import { isUsableDay } from "./typed";

/**
 * Tags the agency uses on customers, stored as they are and shown through
 * useStoredLabels(). The blacklist tag also blocks Umrah bookings in the API.
 */
export const BLACKLIST_TAG = "محظور (Blacklist)";
export const CUSTOMER_TAGS = ["VIP", BLACKLIST_TAG, "معتمر وفي", "عائلة"] as const;
/** Stored tag -> its name in the "labels.customerTag" texts. */
export const TAG_KEYS = {
  VIP: "vip",
  [BLACKLIST_TAG]: "blacklist",
  "معتمر وفي": "loyal",
  عائلة: "family",
} as const satisfies Record<(typeof CUSTOMER_TAGS)[number], string>;

const followUp = z.object({
  id: z.string(),
  text: z.string().trim().min(1).max(1000),
  date: z.string(),
  isDone: z.boolean(),
});
export type FollowUpValue = z.infer<typeof followUp>;

/**
 * The customer form; mirrors the API's CreateCustomerDto. The API keeps one
 * full `name` (Arabic) and `nameLatin`, built from the first and last names
 * on save (`toCustomerPayload`).
 */
const fields = z.object({
  type: z.enum(CUSTOMER_TYPES),
  firstName: requiredText(() => tr("customers.form.firstNameRule"), { max: 100 }),
  lastName: requiredText(() => tr("customers.form.lastNameRule"), { max: 100 }),
  firstNameLatin: optionalText(100),
  lastNameLatin: optionalText(100),
  /** "" when it is not on file. */
  gender: z.enum(["", ...GENDERS]),
  phone: optionalPhone,
  whatsapp: optionalPhone,
  email: optionalEmail,
  address: optionalText(300),
  commune: optionalText(100),
  wilaya: optionalText(100),
  dateOfBirth: optionalPastDate,
  placeOfBirth: optionalText(100),
  nationality: optionalText(50),
  nin: optionalText(30),
  passport: optionalText(30),
  passportIssue: optionalDate,
  passportExpiry: optionalDate,
  passportRenewing: z.boolean(),
  passportExpected: optionalDate,
  fatherName: optionalText(100),
  fatherNameLatin: optionalText(100),
  grandfatherName: optionalText(100),
  grandfatherNameLatin: optionalText(100),
  profession: optionalText(100),
  contactName: optionalText(200),
  contactPhone: optionalPhone,
  meningitisDate: optionalPastDate,
  meningitisType: z.union([z.enum(MENINGITIS_TYPES), z.literal("")]),
  mahramName: optionalText(200),
  mahramRelation: optionalText(50),
  bloodType: z.union([z.enum(BLOOD_TYPES), z.literal("")]),
  healthIssues: optionalText(2000),
  notes: optionalText(5000),
  tags: z.array(z.string()),
  photoFileId: z.string(),
  passportFileId: z.string(),
  meningitisFileId: z.string(),
  followUps: z.array(followUp).max(200),
});

export type CustomerFormValues = z.input<typeof fields>;

/** A child has no phone of their own; everyone else is asked for one. `childAgeLimit` is the agency's (Settings). */
export const needsPhone = (dateOfBirth: string, childAgeLimit: number) => {
  const age = isUsableDay(dateOfBirth) ? ageOn(dateOfBirth, businessToday()) : null;
  return age === null || age >= childAgeLimit;
};

export const customerSchema = (childAgeLimit: number) =>
  fields.refine(({ phone, dateOfBirth }) => phone !== "" || !needsPhone(dateOfBirth, childAgeLimit), {
    path: ["phone"],
    error: () => tr("validation.phoneRequired"),
    // Said together with what is wrong in the other fields, not after them.
    when: () => true,
  });

export const emptyCustomer: CustomerFormValues = {
  type: "Regular",
  firstName: "",
  lastName: "",
  firstNameLatin: "",
  lastNameLatin: "",
  // Never guessed: a woman filed as a man would get no mahram warning.
  gender: "",
  phone: "",
  whatsapp: "",
  email: "",
  address: "",
  commune: "",
  wilaya: "",
  dateOfBirth: "",
  placeOfBirth: "",
  // The form fills in "Algerian" in the reader's language.
  nationality: "",
  nin: "",
  passport: "",
  passportIssue: "",
  passportExpiry: "",
  passportRenewing: false,
  passportExpected: "",
  fatherName: "",
  fatherNameLatin: "",
  grandfatherName: "",
  grandfatherNameLatin: "",
  profession: "",
  contactName: "",
  contactPhone: "",
  meningitisDate: "",
  meningitisType: "",
  mahramName: "",
  mahramRelation: "",
  bloodType: "",
  healthIssues: "",
  notes: "",
  tags: [],
  photoFileId: "",
  passportFileId: "",
  meningitisFileId: "",
  followUps: [],
};

/** First word, and the rest: for customers saved before first/last names existed. */
const splitName = (full: string | null) => {
  const [first = "", ...rest] = (full ?? "").trim().split(/\s+/);
  return [first, rest.join(" ")] as const;
};

/** Form values for editing a stored customer (nulls become ""). */
export function toCustomerFormValues(customer: Customer): CustomerFormValues {
  const [first, last] = splitName(customer.name);
  const [firstLatin, lastLatin] = splitName(customer.nameLatin);
  return {
    type: customer.type,
    firstName: customer.firstName ?? first,
    lastName: customer.lastName ?? last,
    firstNameLatin: customer.firstNameLatin ?? firstLatin,
    lastNameLatin: customer.lastNameLatin ?? lastLatin,
    gender: customer.gender ?? "",
    phone: customer.phone ?? "",
    whatsapp: customer.whatsapp ?? "",
    email: customer.email ?? "",
    address: customer.address ?? "",
    commune: customer.commune ?? "",
    wilaya: customer.wilaya ?? "",
    dateOfBirth: customer.dateOfBirth ?? "",
    placeOfBirth: customer.placeOfBirth ?? "",
    nationality: customer.nationality ?? "",
    nin: customer.nin ?? "",
    passport: customer.passport ?? "",
    passportIssue: customer.passportIssue ?? "",
    passportExpiry: customer.passportExpiry ?? "",
    passportRenewing: customer.passportRenewing,
    passportExpected: customer.passportExpected ?? "",
    fatherName: customer.fatherName ?? "",
    fatherNameLatin: customer.fatherNameLatin ?? "",
    grandfatherName: customer.grandfatherName ?? "",
    grandfatherNameLatin: customer.grandfatherNameLatin ?? "",
    profession: customer.profession ?? "",
    contactName: customer.contactName ?? "",
    contactPhone: customer.contactPhone ?? "",
    meningitisDate: customer.meningitisDate ?? "",
    meningitisType: customer.meningitisType ?? "",
    mahramName: customer.mahramName ?? "",
    mahramRelation: customer.mahramRelation ?? "",
    bloodType: customer.bloodType ?? "",
    healthIssues: customer.healthIssues ?? "",
    notes: customer.notes ?? "",
    tags: customer.tags ?? [],
    photoFileId: customer.photoFileId ?? "",
    passportFileId: customer.passportFileId ?? "",
    meningitisFileId: customer.meningitisFileId ?? "",
    followUps: customer.followUps ?? [],
  };
}

/** Fields that describe one thing: a passport's dates mean nothing beside another number. */
export const TOGETHER = [
  ["firstName", "lastName", "name"],
  ["firstNameLatin", "lastNameLatin", "nameLatin"],
  ["passport", "passportIssue", "passportExpiry", "passportRenewing", "passportExpected"],
  ["meningitisDate", "meningitisType"],
] as const;

/** The request body: the API turns "" into null and builds nothing itself. */
export function toCustomerPayload(values: CustomerFormValues) {
  return {
    ...values,
    name: `${values.firstName} ${values.lastName}`.trim(),
    nameLatin: `${values.firstNameLatin} ${values.lastNameLatin}`.trim(),
  };
}
