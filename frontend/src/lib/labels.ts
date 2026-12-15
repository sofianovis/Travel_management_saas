import type { BloodType, CustomerType, Gender } from "@/lib/api/types";
import { BLOOD_TYPES, CUSTOMER_TYPES, GENDERS } from "@/lib/api/values";

/**
 * Arabic labels for the coded values the API stores as English keys.
 * Typed as complete records, so a new key cannot ship without a label.
 */

export const CUSTOMER_TYPE_LABELS: Record<CustomerType, string> = {
  Regular: "فرد",
  VIP: "مميز (VIP)",
  Corporate: "شركة",
};

export const GENDER_LABELS: Record<Gender, string> = {
  male: "ذكر",
  female: "أنثى",
};

/** `{ value, label }` pairs in the API's order, for selects and filter tabs. */
export const options = <K extends string>(values: readonly K[], labels: Record<K, string>) =>
  values.map((value) => ({ value, label: labels[value] }));

export const CUSTOMER_TYPE_OPTIONS = options(CUSTOMER_TYPES, CUSTOMER_TYPE_LABELS);
export const GENDER_OPTIONS = options(GENDERS, GENDER_LABELS);
/** Blood groups read the same in every language. */
export const BLOOD_TYPE_OPTIONS = BLOOD_TYPES.map((value: BloodType) => ({ value, label: value }));
