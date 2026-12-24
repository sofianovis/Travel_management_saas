"use client";

import { useTranslations } from "use-intl";
import { Controller, useForm, useWatch, type Control, type UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { CustomerPicker } from "@/components/form/CustomerPicker";
import { SelectField } from "@/components/form/SelectField";
import { TextField } from "@/components/form/TextField";
import { useCan, useSessionUser } from "@/components/shell/SessionContext";
import { DueLines } from "@/components/payments/DueLines";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { ChoiceButtons } from "@/components/data/ChoiceButtons";
import { api } from "@/lib/api/client";
import { isAgencyAdmin, useApiAction, useBranches, useDebts } from "@/lib/api/queries";
import type { Debt, TransactionType } from "@/lib/api/types";
import { PAYMENT_METHODS } from "@/lib/api/values";
import { categoriesOf, emptyTransaction, OTHER, transactionSchema, type TransactionFormValues } from "@/lib/forms/finance";
import { businessToday } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { useOptions } from "@/lib/i18n/use-options";
import { SELECTED_BRANCH_KEY } from "@/lib/session";
import { cn } from "cn";
import { FINANCE_KEYS, paymentEndpoint } from "./finance-utils";

const NO_DEBTS: Debt[] = [];

/** Records money in or out. A customer with unpaid bookings pays one of them, or says the money is for something else. */
export function TransactionFormDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        // Escape closes the customer suggestions first, then the dialog.
        onEscapeKeyDown={(e) => {
          if (document.activeElement?.getAttribute("aria-expanded") === "true") e.preventDefault();
        }}
        className="max-h-[92dvh] overflow-y-auto sm:max-w-xl"
      >
        {open && <TransactionForm onDone={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function TransactionForm({ onDone }: { onDone: () => void }) {
  const t = useTranslations("finance.form");
  const common = useTranslations("common");
  const payments = useTranslations("payments");
  const options = useOptions();
  const user = useSessionUser();
  const can = useCan();
  // Recording an expense, and calling one a refund, are rights of their own (the API checks them too).
  const mayExpense = can("expense.record");
  const categories = (kind: TransactionType) => categoriesOf(kind).filter((category) => category !== "refunds" || can("money.refund"));
  const run = useApiAction();
  const { data: branches = [] } = useBranches(isAgencyAdmin(user));

  const form: UseFormReturn<TransactionFormValues> = useForm<TransactionFormValues>({
    // Rebuilt as the customer's unpaid bookings load (react-hook-form reads the latest).
    resolver: (values, context, options) => zodResolver(transactionSchema(debts))(values, context, options),
    // An admin working on one branch records there; staff always record in their own.
    defaultValues: emptyTransaction(localStorage.getItem(SELECTED_BRANCH_KEY) || user?.branchId || ""),
  });
  const { control, handleSubmit, setValue, clearErrors, formState } = form;
  const [type, customerId, customerName, target, method, branchId] = useWatch({
    control,
    name: ["type", "customerId", "customerName", "target", "method", "branchId"],
  });
  const openBranches = branches.filter((b) => !b.closedAt);
  // The admin may be looking at a closed branch's records: ask for an open one.
  const closedBranch = branches.find((b) => b.id === branchId && b.closedAt);

  const income = type === "income";
  const debtQuery = useDebts(customerId, income && customerId !== "");
  const debts: Debt[] = (income && customerId !== "" && debtQuery.data) || NO_DEBTS;
  const debt = debts.find((d) => d.id === target);

  // Each of these changes which fields are asked for, so earlier messages no longer apply.
  const changeType = (next: TransactionType) => {
    clearErrors();
    setValue("type", next);
    setValue("category", next === "income" ? "other_income" : "supplier_payments");
    setValue("target", "");
    setValue("waiting", false);
  };
  const linkCustomer = (id: string, name: string) => {
    clearErrors();
    setValue("customerId", id);
    setValue("customerName", name);
    setValue("target", "");
  };

  const onSubmit = handleSubmit(async (v) => {
    const result = await run(
      () =>
        debt
          ? api.post(paymentEndpoint(debt), { direction: "payment", amount: Number(v.amount), method: v.method, note: v.notes })
          : api.post("/finance", {
              type: v.type,
              category: v.category,
              amount: Number(v.amount),
              method: v.method,
              status: v.waiting && canWait(v) ? "pending" : "confirmed",
              date: v.date,
              ref: v.ref,
              notes: v.notes,
              customerId: income ? v.customerId : "",
              supplierName: income ? "" : v.supplierName,
              branchId: v.branchId,
            }),
      { success: debt ? t("savedDebt", { reference: debt.reference }) : t("saved"), invalidate: FINANCE_KEYS },
    );
    if (result.ok) onDone();
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>{t("title")}</DialogTitle>
        <DialogDescription>{t("description")}</DialogDescription>
      </DialogHeader>

      <ChoiceButtons
        label={t("type")}
        className="w-full"
        options={[
          { value: "income", label: t("income") },
          { value: "expense", label: t("expense"), disabled: !mayExpense },
        ]}
        value={type}
        onChange={changeType}
      />
      {!mayExpense && <p className="text-xs text-muted-foreground">{t("noExpenseRight")}</p>}

      {income ? (
        <>
          <CustomerPicker
            label={t("customer")}
            name={customerName}
            linked={customerId !== ""}
            error={formState.errors.customerName}
            onNameChange={(name) => setValue("customerName", name, { shouldValidate: formState.isSubmitted })}
            onPick={(customer) => linkCustomer(customer.id, customer.name)}
            onUnlink={() => linkCustomer("", customerName)}
            hint={t("customerHint")}
            linkedHint={t("customerLinked")}
          />
          {customerId !== "" && debtQuery.isPending && <Skeleton className="h-16 w-full" />}
          {debts.length > 0 && <DebtChoice control={control} debts={debts} onChoose={() => clearErrors()} />}
        </>
      ) : (
        <TextField control={control} name="supplierName" label={t("supplier")} placeholder={t("supplierHint")} maxLength={200} />
      )}

      {!debt && <SelectField control={control} name="category" label={t("category")} options={options("transactionCategory", categories(type))} />}

      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
        <TextField
          control={control}
          name="amount"
          label={t("amount")}
          inputMode="decimal"
          dir="ltr"
          placeholder="0"
          autoComplete="off"
          addon={
            debt && (
              <Button
                type="button"
                variant="outline"
                className="h-10"
                onClick={() => setValue("amount", String(debt.remaining), { shouldDirty: true, shouldValidate: true })}
              >
                {t("allDue")}
              </Button>
            )
          }
        />
        <SelectField control={control} name="method" label={payments("method")} options={options("paymentMethod", PAYMENT_METHODS)} />
      </div>

      {income && method === "Cheque" && (
        <p className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-xs text-orange-800">{t("cheque")}</p>
      )}
      {!debt && canWait({ type, method }) && (
        <Controller
          control={control}
          name="waiting"
          render={({ field }) => (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                ref={field.ref}
                checked={field.value}
                onChange={(e) => field.onChange(e.target.checked)}
                onBlur={field.onBlur}
                className="size-4 accent-primary"
              />
              {t("waiting")}
            </label>
          )}
        />
      )}

      {!debt && (
        <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
          <TextField control={control} name="date" label={t("date")} type="date" max={businessToday()} />
          <TextField control={control} name="ref" label={t("ref")} maxLength={100} dir="ltr" autoComplete="off" />
        </div>
      )}
      <TextField
        control={control}
        name="notes"
        label={debt ? t("debtNote") : t("notes")}
        placeholder={debt ? undefined : t("notesHint")}
        maxLength={1000}
        autoComplete="off"
      />
      {!debt && (openBranches.length > 1 || closedBranch) && (
        <SelectField
          control={control}
          name="branchId"
          label={t("branch")}
          placeholder={t("chooseBranch")}
          options={openBranches.map((b) => ({ value: b.id, label: b.name }))}
          description={closedBranch && t("closedBranch", { name: closedBranch.name })}
        />
      )}
      {debt && <p className="text-xs text-muted-foreground">{t("debtHelp")}</p>}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          {common("back")}
        </Button>
        {/* Waits for the unpaid bookings, so a payment is never recorded apart from its booking by haste. */}
        <Button type="submit" disabled={formState.isSubmitting || (income && customerId !== "" && debtQuery.isPending)}>
          {formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden />}
          {debt ? t("submitDebt") : t("submit")}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Transfers may be on their way; cash is in hand and cheques always wait. */
const canWait = ({ type, method }: Pick<TransactionFormValues, "type" | "method">) => type === "income" && method !== "Cash" && method !== "Cheque";

/** Which unpaid booking the money is for, or something else. Nothing is preselected. */
function DebtChoice({ control, debts, onChoose }: { control: Control<TransactionFormValues>; debts: Debt[]; onChoose: () => void }) {
  const t = useTranslations("finance.form");
  const finance = useTranslations("finance");
  const labels = useTranslations("labels");
  const money = useMoney();
  return (
    <Controller
      control={control}
      name="target"
      render={({ field, fieldState }) => {
        const option = (value: string, label: string, hint?: string, debt?: Debt) => (
          <label
            key={value}
            className={cn(
              "flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm has-focus-visible:ring-2 has-focus-visible:ring-ring/50",
              field.value === value ? "border-primary bg-primary/5" : "hover:bg-muted",
            )}
          >
            <input
              type="radio"
              name={field.name}
              value={value}
              checked={field.value === value}
              onChange={() => {
                field.onChange(value);
                onChoose();
              }}
              className="accent-primary"
            />
            <span className="min-w-0 flex-1">
              <span className="font-bold">{label}</span>
              {hint && <span className="block truncate text-xs text-muted-foreground">{hint}</span>}
              {debt && <DueLines late={debt.late} next={debt.next} remaining={debt.remaining} className="max-w-none" />}
            </span>
            {debt && <span className="shrink-0 font-bold text-red-600">{money(debt.remaining)}</span>}
          </label>
        );
        return (
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">{t("target")}</legend>
            {debts.map((d) =>
              option(d.id, `${d.bookingType ? labels(`bookingType.${d.bookingType}`) : finance("umrah")} ${d.reference}`, d.title ?? undefined, d),
            )}
            {option(OTHER, t("other"), t("otherHint"))}
            <FieldError errors={[fieldState.error]} />
          </fieldset>
        );
      }}
    />
  );
}
