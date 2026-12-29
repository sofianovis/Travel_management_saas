import type { AgencyFormValues } from "./settings";

/** The agency's settings, one part on the screen at a time. */
export const AGENCY_PARTS = ["identity", "licence", "money", "terms", "umrah"] as const;
export type AgencyPart = (typeof AGENCY_PARTS)[number];

/** Where each field is. A field added to the form must be given its part here. */
const PART_OF: Record<keyof AgencyFormValues, AgencyPart> = {
  agencyName: "identity",
  phone: "identity",
  email: "identity",
  address: "identity",
  logoFileId: "identity",
  whatsapp: "identity",
  workingHours: "identity",
  facebookUrl: "identity",
  instagramUrl: "identity",
  rc: "identity",
  nif: "identity",
  nis: "identity",
  nai: "identity",
  licenceNumber: "licence",
  licenceCategory: "licence",
  licenceExpiry: "licence",
  insuranceCompany: "licence",
  insurancePolicy: "licence",
  insuranceExpiry: "licence",
  bankName: "money",
  rib: "money",
  monthlyTarget: "money",
  cashWithoutTill: "money",
  bookingTerms: "terms",
  cancellationPolicy: "terms",
  cancellationBase: "umrah",
  cancellationClaim: "umrah",
  mahramRule: "umrah",
  childAgeLimit: "umrah",
  pilgrimDocuments: "umrah",
  followUpSteps: "umrah",
  umrahTerms: "umrah",
};

/** The parts that hold these fields (those changed, or refused), in the order of the screen. */
export const partsWith = (fields: readonly string[]): AgencyPart[] =>
  AGENCY_PARTS.filter((part) => fields.some((field) => PART_OF[field as keyof AgencyFormValues] === part));
