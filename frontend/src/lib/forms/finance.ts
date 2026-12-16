import { z } from "zod";
import type { Debt, LedgerEntry, TransactionType } from "@/lib/api/types";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, PAYMENT_METHODS, TRANSACTION_TYPES } from "@/lib/api/values";
import { businessToday, formatMoney } from "@/lib/format";
import { EXPENSE_CATEGORY_OPTIONS, INCOME_CATEGORY_OPTIONS } from "@/lib/labels";
import { amountText, optionalText, requiredText } from "./fields";

/** `target` when the customer is paying for something that is not one of their bookings. */
export const OTHER = "other";

export const categoryOptions = (type: TransactionType) => (type === "income" ? INCOME_CATEGORY_OPTIONS : EXPENSE_CATEGORY_OPTIONS);

const category = z.enum([...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES]);
const requiredDate = z
  .string()
  .min(1, "التاريخ مطلوب")
  .refine((value) => value <= businessToday(), "لا يمكن تسجيل حركة بتاريخ لم يأتِ بعد");

/**
 * A new ledger entry. `debts` are the chosen customer's unpaid bookings:
 * when there are any, staff must say which one is being paid, or that the
 * money is for something else.
 */
export const transactionSchema = (debts: readonly Debt[]) =>
  z
    .object({
      type: z.enum(TRANSACTION_TYPES),
      /** "" when no customer is linked. */
      customerId: z.string(),
      customerName: optionalText(200),
      /** A booking's id, OTHER, or "" while not chosen. */
      target: z.string(),
      category,
      amount: amountText("المبلغ", { positive: true }),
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
      // Entries keep a link to the file, not a typed name: without this the name would be lost.
      if (v.type === "income" && v.customerName && !v.customerId) issue("customerName", "اختر العميل من القائمة، أو امسح الاسم واكتبه في البيان");
      const debt = v.type === "income" ? debts.find((d) => d.id === v.target) : undefined;
      if (v.type === "income" && debts.length > 0 && !debt && v.target !== OTHER) issue("target", "اختر الحجز الذي تُدفع عليه، أو «شيء آخر»");
      if (debt && Number(v.amount) > debt.remaining) issue("amount", `المبلغ يتجاوز المتبقي على الحجز (${formatMoney(debt.remaining)})`);
      // The API keeps a booking payment's note to 200 characters.
      if (debt && v.notes.length > 200) issue("notes", "النص طويل جداً (الحد الأقصى 200 حرف)");
      if (!debt && !v.notes) issue("notes", "البيان مطلوب");
    });

export type TransactionFormValues = z.input<ReturnType<typeof transactionSchema>>;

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
  notes: requiredText("البيان", { max: 1000 }),
});

export type TransactionEditValues = z.input<typeof transactionEditSchema>;

export const toEditValues = (entry: LedgerEntry): TransactionEditValues => ({
  category: entry.category,
  ref: entry.ref ?? "",
  supplierName: entry.supplierName ?? "",
  notes: entry.notes ?? "",
});

export const voidSchema = z.object({
  reason: z.string().trim().min(3, "اكتب سبب الإلغاء (3 أحرف على الأقل)").max(500, "النص طويل جداً (الحد الأقصى 500 حرف)"),
});

/** Cash counted in the drawer, at the start or the end of a shift; 0 is allowed. */
export const cashSchema = (label: string) => z.object({ cash: amountText(label) });
