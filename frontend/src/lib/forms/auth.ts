import { z } from "zod";
import { tr } from "../i18n/browser";
import { currentPassword, email, newPassword, requiredText } from "./fields";
import { RESERVED_SUBDOMAINS, SUBDOMAIN_PATTERN } from "./rules";

/** Sign-in form (POST /auth/login). */
export const loginSchema = z.object({
  email,
  password: currentPassword,
});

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
