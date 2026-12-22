import { z } from "zod";
import { tr } from "../i18n/browser";
import { currentPassword, email, newPassword, requiredText } from "./fields";
import { RESERVED_SUBDOMAINS, SUBDOMAIN_PATTERN } from "./rules";

/** Sign-in form (POST /auth/login). */
export const loginSchema = z.object({
  email,
  password: currentPassword,
});

/** A two-step sign-in code: 6 digits from the phone app, or a recovery code; the API tells which. */
const code = requiredText(() => tr("auth.twoFactor.code"), { max: 20 });

/** The code step of a sign-in, the first code when setting up, and new recovery codes. */
export const codeSchema = z.object({ code });

/** The password asked again before two-step sign-in is turned on. */
export const passwordCheckSchema = z.object({ password: currentPassword });

/** Turning two-step sign-in off: the password and a code. */
export const disableTwoFactorSchema = z.object({ password: currentPassword, code });

/** Agency sign-up form (POST /auth/register); mirrors the API's RegisterDto. */
export const registerSchema = z.object({
  agencyName: requiredText(() => tr("auth.register.agencyName"), { min: 2, max: 120 }),
  subdomain: z
    .string()
    .trim()
    .toLowerCase()
    .regex(SUBDOMAIN_PATTERN, { error: () => tr("auth.register.subdomainInvalid") })
    .refine((value) => !RESERVED_SUBDOMAINS.includes(value), { error: () => tr("auth.register.subdomainReserved") }),
  adminName: requiredText(() => tr("auth.register.adminName"), { min: 2, max: 100 }),
  email,
  password: newPassword,
});

/** Keeps only the characters a subdomain may contain, as the user types. */
export function cleanSubdomain(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9-]/g, "");
}
