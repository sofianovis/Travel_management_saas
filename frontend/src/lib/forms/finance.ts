import { z } from "zod";
import type { Debt, LedgerEntry, TransactionCategory, TransactionType } from "@/lib/api/types";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, PAYMENT_METHODS, TRANSACTION_TYPES } from "@/lib/api/values";
import { businessToday, subtractMoney } from "@/lib/format";
import { tr, trMoney } from "@/lib/i18n/browser";
import { amountText, optionalText, requiredText, type FieldLabel } from "./fields";
import { isUsableDay } from "./typed";

/** `target` when the customer is paying for something that is not one of their bookings. */
export const OTHER = "other";

/** The categories an entry of this type can have. */
export const categoriesOf = (type: TransactionType): readonly TransactionCategory[] => (type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES);

const category = z.enum([...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES]);
const requiredDate = z
  .string()
  .min(1, { error: () => tr("validation.required", { label: tr("finance.rules.date") }) })
  .refine((value) => value === "" || isUsableDay(value), { error: () => tr("validation.dateInvalid") })
  .refine((value) => value <= businessToday(), { error: () => tr("finance.rules.future") });

/**
 * A new ledger entry. `debts` are the unpaid bookings of the chosen customer, or the one found by its number:
 * when there are any, staff must say which one is being paid, or that the
 * money is for something else. `branches`: those an admin chooses from.
 */
export const transactionSchema = (debts: readonly Debt[], branches: readonly string[] = []) =>
  z
    .object({
      type: z.enum(TRANSACTION_TYPES),
      /** "" when no customer is linked. */
      customerId: z.string(),
      customerName: optionalText(200),
      /** A booking's id, OTHER, or "" while not chosen. */
      target: z.string(),
      /** "" until chosen: an expense starts without one, so none is filed by habit. */
      category: z.union([category, z.literal("")]),
      amount: amountText(() => tr("finance.table.amount"), { positive: true }),
      method: z.enum(PAYMENT_METHODS),
      /** A bank payment that has not arrived yet (cheques always wait). */
      waiting: z.boolean(),
      date: requiredDate,
      ref: optionalText(100),
      supplierName: optionalText(200),
      notes: optionalText(1000),
      branchId: z.string(),
    })
    .superRefine((v, ctx) => {
      const issue = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
      const debt = v.type === "income" ? debts.find((d) => d.id === v.target) : undefined;
      // Entries keep a link to the file, not a typed name: without this the name would be lost.
      if (v.type === "income" && !debt && v.customerName && !v.customerId) issue("customerName", tr("finance.rules.customer"));
      if (!debt && !v.category) issue("category", tr("validation.required", { label: tr("finance.form.category") }));
      if (v.type === "income" && debts.length > 0 && !debt && v.target !== OTHER) issue("target", tr("finance.rules.target"));
      if (debt && Number(v.amount) > debt.remaining) issue("amount", tr("finance.rules.tooMuch", { amount: trMoney(debt.remaining) }));
      // The API keeps a booking payment's note to 200 characters.
      if (debt && v.notes.length > 200) issue("notes", tr("validation.tooLong", { max: "200" }));
      // An entry without its branch would be missing from that branch's figures.
      if (!debt && branches.length > 1 && !branches.includes(v.branchId)) issue("branchId", tr("finance.form.chooseBranch"));
      if (!debt && !v.notes) issue("notes", tr("validation.required", { label: tr("finance.form.notes") }));
    });

export type TransactionFormValues = z.input<ReturnType<typeof transactionSchema>>;

/** Without the date when a booking is paid, which is recorded today: a wrong one would refuse the entry, without a field to show it. */
export const askedOnly = (values: TransactionFormValues, debts: Debt[]): TransactionFormValues =>
  values.type === "income" && debts.some((debt) => debt.id === values.target) ? { ...values, date: businessToday() } : values;

export const emptyTransaction = (branchId: string): TransactionFormValues => ({
  type: "income",
  customerId: "",
  customerName: "",
  target: "",
  category: "other_income",
  amount: "",
  method: "Cash",
  waiting: false,
  date: businessToday(),
  ref: "",
  supplierName: "",
  notes: "",
  branchId,
});

/** What can be corrected on a saved entry: its description, never its money. */
export const transactionEditSchema = z.object({
  category,
  ref: optionalText(100),
  supplierName: optionalText(200),
  notes: requiredText(() => tr("finance.form.notes"), { max: 1000 }),
});

export type TransactionEditValues = z.input<typeof transactionEditSchema>;

export const toEditValues = (entry: LedgerEntry): TransactionEditValues => ({
  category: entry.category,
  ref: entry.ref ?? "",
  supplierName: entry.supplierName ?? "",
  notes: entry.notes ?? "",
});

export const voidSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, { error: () => tr("finance.rules.reason") })
    .max(500, { error: () => tr("validation.tooLong", { max: "500" }) }),
});

/** Cash counted in the drawer at the start of a shift; 0 is allowed. */
export const cashSchema = (label: FieldLabel) => z.object({ cash: amountText(label) });

/** Cash counted at the end of a shift; when it is not what was expected, the reason is asked for. */
export const closeTillSchema = (expected: number) =>
  z
    .object({ cash: amountText(() => tr("finance.shift.countedCash")), reason: optionalText(500) })
    .refine((values) => subtractMoney(Number(values.cash), expected) === 0 || values.reason.length >= 3, {
      path: ["reason"],
      error: () => tr("finance.rules.gapReason"),
    });
export type CloseTillValues = z.input<ReturnType<typeof closeTillSchema>>;
