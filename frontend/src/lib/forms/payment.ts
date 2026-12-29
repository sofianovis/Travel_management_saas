import { z } from "zod";
import type { PaymentMethod } from "@/lib/api/types";
import { PAYMENT_METHODS } from "@/lib/api/values";
import { tr } from "../i18n/browser";
import { amountText, optionalText } from "./fields";

/** One payment or refund, at most `max` (what is still due, or what was paid). */
export const paymentSchema = (max: number, tooMuch: string) =>
  z.object({
    amount: amountText(() => tr("payments.amount"), { positive: true }).refine((value) => !(Number(value) > max), tooMuch),
    method: z.enum(PAYMENT_METHODS),
    /** Cheque or transfer number; kept in the ledger entry's notes. */
    note: optionalText(200),
    /** Cash a closed till has already counted: it goes in no till. */
    alreadyCounted: z.boolean(),
  });

export type PaymentFormValues = { amount: string; method: PaymentMethod; note: string; alreadyCounted: boolean };
