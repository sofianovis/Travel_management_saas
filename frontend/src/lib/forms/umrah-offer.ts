import { z } from "zod";
import type { UmrahPackageDetail } from "@/lib/api/types";
import { tr } from "@/lib/i18n/browser";
import { linesOf, tripDays } from "@/lib/umrah/offer";
import { optionalText } from "./fields";

/** The API's limits (backend: umrah.dto.ts). */
export const MAX_DAYS = 90;
const LIST = { lines: 40, length: 200 };

/** One item per line. */
const list = z
  .string()
  .refine((text) => linesOf(text).length <= LIST.lines, { error: () => tr("umrah.rules.tooManyLines", { max: String(LIST.lines) }) })
  .refine((text) => linesOf(text).every((line) => line.length <= LIST.length), {
    error: () => tr("umrah.rules.lineTooLong", { max: String(LIST.length) }),
  });

/**
 * The programme by day and the services. There is a line for each day of the
 * trip, in order; those left empty are not stored. `length` is the number of
 * days of the trip, null while its dates are unknown.
 */
export const offerSchema = (length: number | null) =>
  z.object({ days: z.array(z.object({ details: optionalText(2000) })), included: list, excluded: list }).superRefine(({ days }, ctx) => {
    if (length === null) return;
    days.forEach(({ details }, index) => {
      if (details && index >= length) ctx.addIssue({ code: "custom", path: ["days", index, "details"], message: tr("umrah.rules.dayAfterReturn") });
    });
  });

type OfferSchema = ReturnType<typeof offerSchema>;
export type OfferFormValues = z.input<OfferSchema>;

export const packageDays = (pkg: Pick<UmrahPackageDetail, "departure" | "returnDate">) =>
  tripDays({ departure: pkg.departure ?? "", returnDate: pkg.returnDate ?? "" });

export function toOfferFormValues(pkg: UmrahPackageDetail): OfferFormValues {
  const written = new Map(pkg.days.map(({ day, details }) => [day, details]));
  // Days written before the trip was shortened stay visible.
  const count = Math.min(Math.max(packageDays(pkg) ?? 1, ...written.keys()), MAX_DAYS);
  return {
    days: Array.from({ length: count }, (_, index) => ({ details: written.get(index + 1) ?? "" })),
    included: pkg.included.join("\n"),
    excluded: pkg.excluded.join("\n"),
  };
}

export const toOfferPayload = ({ days, included, excluded }: z.output<OfferSchema>) => ({
  days: days.map(({ details }, index) => ({ day: index + 1, details })).filter(({ details }) => details !== ""),
  included: linesOf(included),
  excluded: linesOf(excluded),
});
