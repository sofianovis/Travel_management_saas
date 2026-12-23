/** Fields of a customer that a list can fill, in the order of the screens. Stored under the same names by the API. */
export const IMPORT_FIELDS = [
  "name",
  "firstName",
  "lastName",
  "nameLatin",
  "firstNameLatin",
  "lastNameLatin",
  "passport",
  "passportIssue",
  "passportExpiry",
  "dateOfBirth",
  "placeOfBirth",
  "gender",
  "nationality",
  "nin",
  "phone",
  "whatsapp",
  "email",
  "address",
  "commune",
  "wilaya",
  "fatherName",
  "fatherNameLatin",
  "grandfatherName",
  "grandfatherNameLatin",
  "profession",
  "contactName",
  "contactPhone",
  "meningitisDate",
  "bloodType",
  "healthIssues",
  "notes",
] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number];

/** One line's values, as text; "" when empty. Dates are "YYYY-MM-DD". */
export type ImportValues = Record<ImportField, string>;

export const emptyValues = () => Object.fromEntries(IMPORT_FIELDS.map((field) => [field, ""])) as ImportValues;

export const DATE_FIELDS: readonly ImportField[] = ["passportIssue", "passportExpiry", "dateOfBirth", "meningitisDate"];
export const PHONE_FIELDS = ["phone", "whatsapp", "contactPhone"] as const satisfies readonly ImportField[];

/** Longest value the API stores (CreateCustomerDto). */
export const MAX_LENGTHS: Partial<Record<ImportField, number>> = {
  name: 200,
  firstName: 100,
  lastName: 100,
  nameLatin: 200,
  firstNameLatin: 100,
  lastNameLatin: 100,
  passport: 30,
  placeOfBirth: 100,
  nationality: 50,
  nin: 30,
  email: 254,
  address: 300,
  commune: 100,
  wilaya: 100,
  fatherName: 100,
  fatherNameLatin: 100,
  grandfatherName: 100,
  grandfatherNameLatin: 100,
  profession: 100,
  contactName: 200,
  healthIssues: 2000,
  notes: 5000,
};

/**
 * Why a value of the file cannot be saved as it is. Nothing is guessed or
 * dropped in silence: staff correct the value, or choose to leave it empty.
 */
export type ProblemKind =
  /** Not a date we understand, or one that does not exist (31/02). */
  | "date"
  /** Only a year: common for people born before the civil registers. */
  | "yearOnly"
  /** A birth date in the future, a passport that expired in 1930... */
  | "dateRange"
  | "phone"
  | "email"
  /** A passport or national number without any digit, or with something else than letters and digits. */
  | "document"
  /** Excel keeps 15 digits of a number: the end of an 18-digit NIN is gone. */
  | "digitsLost"
  /** Excel drops the zeros a number starts with. */
  | "zerosLost"
  | "gender"
  | "bloodType"
  | "tooLong";

/** `raw`: what the file says, shown beside the field. */
export type CellProblem = { kind: ProblemKind; raw: string };
