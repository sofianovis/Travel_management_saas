import { z } from "zod";
import type { AgencySettings, Branch, StaffUser } from "@/lib/api/types";
import {
  AGENCY_ASSIGNABLE_ROLES,
  CANCELLATION_BASES,
  CANCELLATION_CLAIMS,
  CASH_RULES,
  FOLLOW_UP_STEPS,
  MAHRAM_RULES,
  LICENCE_CATEGORIES,
  PILGRIM_DOCUMENTS,
  RIGHTS,
} from "@/lib/api/values";
import { roleRights } from "@/lib/rights";
import { tr } from "@/lib/i18n/browser";
import {
  amountText,
  currentPassword,
  email,
  newPassword,
  optionalDate,
  optionalEmail,
  optionalPhone,
  optionalText,
  requiredText,
  wholeText,
} from "./fields";
import { PASSWORD_MIN_LENGTH, RIB_PATTERN } from "./rules";
import { termsSchema, toTermsValues } from "./umrah-terms";

/** A full web address, as the API wants it; "" when there is none. */
const optionalLink = z
  .string()
  .trim()
  .max(300, { error: () => tr("settings.rules.linkTooLong") })
  .refine((value) => value === "" || z.url({ protocol: /^https?$/, hostname: z.regexes.domain }).safeParse(value).success, {
    error: () => tr("settings.rules.link"),
  });

/** The agency's details (PATCH /settings). */
export const agencySchema = z.object({
  agencyName: requiredText(() => tr("settings.agency.name"), { min: 2, max: 120 }),
  phone: optionalPhone,
  email: optionalEmail,
  address: optionalText(300),
  logoFileId: z.string(),
  rc: optionalText(50),
  nif: optionalText(50),
  nis: optionalText(50),
  nai: optionalText(50),
  licenceNumber: optionalText(50),
  licenceCategory: z.union([z.enum(LICENCE_CATEGORIES), z.literal("")]),
  licenceExpiry: optionalDate,
  insuranceCompany: optionalText(120),
  insurancePolicy: optionalText(50),
  insuranceExpiry: optionalDate,
  bankName: optionalText(120),
  // Typed with or without spaces between the groups; the API stores the digits.
  rib: z.string().refine((value) => value.trim() === "" || RIB_PATTERN.test(value.replace(/[\s-]/g, "")), { error: () => tr("settings.rules.rib") }),
  monthlyTarget: amountText(() => tr("settings.rules.target"), { optional: true }),
  // The API's bounds (backend: CHILD_AGE_LIMITS).
  childAgeLimit: wholeText({ min: 3, max: 18 }, () => tr("settings.rules.childAge")),
  umrahTerms: termsSchema,
  cancellationBase: z.enum(CANCELLATION_BASES),
  cancellationClaim: z.enum(CANCELLATION_CLAIMS),
  mahramRule: z.enum(MAHRAM_RULES),
  cashWithoutTill: z.enum(CASH_RULES),
  pilgrimDocuments: z.array(z.enum(PILGRIM_DOCUMENTS)),
  followUpSteps: z.array(z.enum(FOLLOW_UP_STEPS)),
  whatsapp: optionalPhone,
  workingHours: optionalText(200),
  facebookUrl: optionalLink,
  instagramUrl: optionalLink,
  bookingTerms: optionalText(3000),
  cancellationPolicy: optionalText(3000),
});

export type AgencyFormValues = z.input<typeof agencySchema>;

export const toAgencyValues = (s: AgencySettings): AgencyFormValues => ({
  agencyName: s.agencyName,
  phone: s.phone ?? "",
  email: s.email ?? "",
  address: s.address ?? "",
  logoFileId: s.logoFileId ?? "",
  rc: s.rc ?? "",
  nif: s.nif ?? "",
  nis: s.nis ?? "",
  nai: s.nai ?? "",
  licenceNumber: s.licenceNumber ?? "",
  licenceCategory: s.licenceCategory ?? "",
  licenceExpiry: s.licenceExpiry ?? "",
  insuranceCompany: s.insuranceCompany ?? "",
  insurancePolicy: s.insurancePolicy ?? "",
  insuranceExpiry: s.insuranceExpiry ?? "",
  bankName: s.bankName ?? "",
  rib: s.rib ?? "",
  // 0 is "no target".
  monthlyTarget: s.monthlyTarget ? String(s.monthlyTarget) : "",
  childAgeLimit: String(s.childAgeLimit),
  umrahTerms: toTermsValues(s.umrahTerms),
  cancellationBase: s.cancellationBase,
  cancellationClaim: s.cancellationClaim,
  mahramRule: s.mahramRule,
  cashWithoutTill: s.cashWithoutTill,
  pilgrimDocuments: [...s.pilgrimDocuments],
  followUpSteps: [...s.followUpSteps],
  whatsapp: s.whatsapp ?? "",
  workingHours: s.workingHours ?? "",
  facebookUrl: s.facebookUrl ?? "",
  instagramUrl: s.instagramUrl ?? "",
  bookingTerms: s.bookingTerms ?? "",
  cancellationPolicy: s.cancellationPolicy ?? "",
});

/** A branch (POST and PATCH /settings/branches). */
export const branchSchema = z.object({
  name: requiredText(() => tr("settings.branches.name"), { min: 2, max: 100 }),
  address: optionalText(300),
  phone: optionalPhone,
});

export type BranchFormValues = z.input<typeof branchSchema>;

export const toBranchValues = (branch: Branch | null): BranchFormValues => ({
  name: branch?.name ?? "",
  address: branch?.address ?? "",
  phone: branch?.phone ?? "",
});

/** A staff account (POST and PATCH /settings/users). On edit, an empty password keeps the current one. */
export const staffSchema = (editing: boolean) =>
  z
    .object({
      name: requiredText(() => tr("settings.rules.staffName"), { min: 2, max: 100 }),
      email,
      password: editing
        ? z.union([z.literal(""), newPassword], { error: () => tr("validation.passwordTooShort", { min: String(PASSWORD_MIN_LENGTH) }) })
        : newPassword,
      role: z.enum([...AGENCY_ASSIGNABLE_ROLES, "superadmin"]),
      branchId: z.string(),
      rights: z.array(z.enum(RIGHTS)),
      refundLimit: amountText(() => tr("settings.staff.refundLimit"), { optional: true }),
    })
    // The API shows nothing to staff without a branch; admins see them all.
    .refine((v) => v.branchId !== "" || v.role === "admin" || v.role === "superadmin", {
      path: ["branchId"],
      error: () => tr("settings.rules.branch"),
    });

export type StaffFormValues = z.input<ReturnType<typeof staffSchema>>;

export const toStaffValues = (user: StaffUser | null, branchId: string): StaffFormValues => ({
  name: user?.name ?? "",
  email: user?.email ?? "",
  password: "",
  role: user?.role ?? "employee",
  branchId: user ? (user.branchId ?? "") : branchId,
  rights: [...(user?.rights ?? roleRights("employee"))],
  refundLimit: user?.refundLimit == null ? "" : String(user.refundLimit),
});

/**
 * The rights part of a staff account request: nothing for admins, who have
 * every right; otherwise the ticked rights and the limit ("" = no limit).
 */
export const toStaffRights = ({ role, rights, refundLimit }: Pick<StaffFormValues, "role" | "rights" | "refundLimit">) =>
  role === "admin" || role === "superadmin" ? {} : { rights, refundLimit: refundLimit.trim() === "" ? null : refundLimit.trim() };

/** The user's own password (POST /auth/password). */
export const passwordSchema = z
  .object({ currentPassword, newPassword, confirmation: z.string() })
  .refine((v) => v.newPassword !== v.currentPassword, { path: ["newPassword"], error: () => tr("settings.rules.samePassword") })
  .refine((v) => v.confirmation === v.newPassword, { path: ["confirmation"], error: () => tr("settings.rules.confirmation") });

export type PasswordFormValues = z.input<typeof passwordSchema>;
