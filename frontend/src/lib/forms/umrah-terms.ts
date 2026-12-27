import { z } from "zod";
import type { OfferTerms } from "@/lib/api/types";
import { SHARE_UNITS } from "@/lib/api/values";
import { tr } from "@/lib/i18n/browser";
import { MAX_PAYMENTS } from "@/lib/umrah/instalments";
import { amountText, wholeText } from "./fields";

/** The API's limits (backend: umrah-terms.ts). The first step, from the booking on, has its own field. */
const DAYS = { min: 1, max: 365 };
const BALANCE_DAYS = { min: 0, max: 365 };
const PAYMENTS = { min: 1, max: MAX_PAYMENTS };
export const MAX_DATED_STEPS = 9;

const unit = z.enum(SHARE_UNITS);
const withinPercent = (share: { unit: string; value: string }) => share.unit !== "percent" || !(Number(share.value) > 100);
const tooHigh = { error: () => tr("umrahTerms.rules.percent"), path: ["value"] };

/** A percentage or an amount; "" when there is none. */
const optionalShare = (label: () => string) => z.object({ value: amountText(label, { optional: true }), unit }).refine(withinPercent, tooHigh);

/** The payment and cancellation terms, as typed (`toTermsPayload` for the API). */
export const termsSchema = z
  .object({
    deposit: optionalShare(() => tr("umrahTerms.rules.deposit")),
    balanceDays: wholeText(BALANCE_DAYS, () => tr("umrahTerms.rules.balanceDays"), { optional: true }),
    payments: wholeText(PAYMENTS, () => tr("umrahTerms.rules.payments"), { optional: true }),
    fromBooking: optionalShare(() => tr("umrahTerms.rules.kept")),
    steps: z.array(
      z
        .object({
          days: wholeText(DAYS, () => tr("umrahTerms.rules.days")),
          value: amountText(() => tr("umrahTerms.rules.kept")),
          unit,
        })
        .refine(withinPercent, tooHigh),
    ),
  })
  .superRefine(({ steps, balanceDays, payments }, ctx) => {
    // They are dated from the balance date.
    if (Number(payments) > 1 && balanceDays === "") {
      ctx.addIssue({ code: "custom", path: ["balanceDays"], message: tr("umrahTerms.rules.paymentsNeedDate") });
    }
    steps.forEach(({ days }, index) => {
      const first = steps.findIndex((step) => Number(step.days) === Number(days));
      if (first < index) ctx.addIssue({ code: "custom", path: ["steps", index, "days"], message: tr("umrahTerms.rules.sameDays") });
    });
  });

export type TermsFormValues = z.input<typeof termsSchema>;

/** Every form with these fields keeps them under this name (components/umrah/TermsFields). */
export interface WithTerms {
  umrahTerms: TermsFormValues;
}

const shareInput = (share: { unit: TermsFormValues["deposit"]["unit"]; value: number } | null | undefined): TermsFormValues["deposit"] =>
  share ? { value: String(share.value), unit: share.unit } : { value: "", unit: "percent" };

export const toTermsValues = (terms: OfferTerms | null): TermsFormValues => ({
  deposit: shareInput(terms?.deposit),
  balanceDays: terms?.balanceDays == null ? "" : String(terms.balanceDays),
  payments: terms?.payments == null ? "" : String(terms.payments),
  fromBooking: shareInput(terms?.steps.find((step) => step.days === null)),
  steps: (terms?.steps ?? []).filter((step) => step.days !== null).map((step) => ({ days: String(step.days), ...shareInput(step) })),
});

/** The terms alone: the API adds the agency's own rules to them. */
export const toOfferTerms = ({ deposit, balanceDays, payments, steps }: OfferTerms): OfferTerms => ({ deposit, balanceDays, payments, steps });

/** The request body. A deposit of 0 is no deposit; a step of 0 says that nothing is kept yet. */
export const toTermsPayload = ({ deposit, balanceDays, payments, fromBooking, steps }: TermsFormValues): OfferTerms => {
  const share = ({ unit, value }: TermsFormValues["deposit"]) => ({ unit, value: Number(value) });
  return {
    deposit: Number(deposit.value) > 0 ? share(deposit) : null,
    balanceDays: balanceDays.trim() === "" ? null : Number(balanceDays),
    payments: payments.trim() === "" ? null : Number(payments),
    steps: [
      ...(fromBooking.value.trim() === "" ? [] : [{ days: null, ...share(fromBooking) }]),
      ...steps.map((step) => ({ days: Number(step.days), ...share(step) })),
    ],
  };
};

/** Invented figures, only to show how the terms are written: the agency puts its own. */
export const EXAMPLE_TERMS: TermsFormValues = toTermsValues({
  deposit: { unit: "percent", value: 30 },
  balanceDays: 30,
  payments: 3,
  steps: [
    { days: null, unit: "percent", value: 10 },
    { days: 45, unit: "percent", value: 30 },
    { days: 15, unit: "percent", value: 50 },
    { days: 5, unit: "percent", value: 100 },
  ],
});

/** Whether nothing was typed yet. */
export const isBlank = ({ deposit, balanceDays, payments, fromBooking, steps }: TermsFormValues) =>
  deposit.value === "" && balanceDays === "" && payments === "" && fromBooking.value === "" && steps.length === 0;
