"use client";

import { useId, useState } from "react";
import { useTranslations } from "use-intl";
import { Controller, useForm, useWatch, type Control, type UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Search } from "lucide-react";
import { CustomerPicker } from "@/components/form/CustomerPicker";
import { SelectField } from "@/components/form/SelectField";
import { TextField } from "@/components/form/TextField";
import { useCan, useSessionUser } from "@/components/shell/SessionContext";
import { CashNotice } from "@/components/payments/CashNotice";
import { PaymentSaved } from "@/components/payments/PaymentSaved";
import { DueLines } from "@/components/payments/DueLines";
import { Button } from "@/components/ui/button";
import { Dialog, DialogCancel, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ChoiceButtons } from "@/components/data/ChoiceButtons";
import { ReadFailed } from "@/components/data/ReadFailed";
import { useTyped } from "@/components/ui/window-guard";
import { isAgencyAdmin, useApiAction, useBranches, useDebts } from "@/lib/api/queries";
import type { Branch, Debt, Receipt, TransactionType, WithReceipt } from "@/lib/api/types";
import { PAYMENT_METHODS } from "@/lib/api/values";
import { askedOnly, categoriesOf, emptyTransaction, OTHER, transactionSchema, type TransactionFormValues } from "@/lib/forms/finance";
import { businessToday, isolated } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { useOptions } from "@/lib/i18n/use-options";
import { getSelectedBranch } from "@/lib/session";
import { cn } from "cn";
import { FINANCE_KEYS, paymentEndpoint } from "./finance-utils";

const NO_DEBTS: Debt[] = [];
const NO_BRANCHES: Branch[] = [];

/** Money received, with whom its receipt goes to: `phone` is undefined when nobody was named. */
interface Received {
  receipt: Receipt;
  customerName: string;
  phone?: string | null;
}

/** Records money in or out. A customer with unpaid bookings pays one of them, or says the money is for something else. */
export function TransactionFormDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [saved, setSaved] = useState<Received | null>(null);
  const close = () => {
    onClose();
    setSaved(null);
  };
  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent
        // Escape closes the customer suggestions first, then the dialog.
        onEscapeKeyDown={(e) => {
          if (document.activeElement?.getAttribute("aria-expanded") === "true") e.preventDefault();
        }}
        className={saved ? "sm:max-w-md" : "max-h-[92dvh] overflow-y-auto sm:max-w-xl"}
      >
        {open && (saved ? <PaymentSaved {...saved} onClose={close} /> : <TransactionForm onDone={close} onReceived={setSaved} />)}
      </DialogContent>
    </Dialog>
  );
}

function TransactionForm({ onDone, onReceived }: { onDone: () => void; onReceived: (received: Received) => void }) {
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
  const { data: knownBranches, error: branchesError } = useBranches(isAgencyAdmin(user));
  const branches = knownBranches ?? NO_BRANCHES;
  const openBranches = branches.filter((b) => !b.closedAt);

  const form: UseFormReturn<TransactionFormValues> = useForm<TransactionFormValues>({
    // Rebuilt as the customer's unpaid bookings load (react-hook-form reads the latest).
    resolver: (values, context, options) =>
      zodResolver(
        transactionSchema(
          debts,
          openBranches.map(({ id }) => id),
        ),
      )(askedOnly(values, debts), context, options),
    // An admin working on one branch records there; staff always record in their own.
    defaultValues: emptyTransaction(getSelectedBranch() || user?.branchId || ""),
  });
  const { control, handleSubmit, setValue, clearErrors, formState } = form;
  useTyped(formState.isDirty, formState.isSubmitting);
  const [type, customerId, customerName, target, method, branchId] = useWatch({
    control,
    name: ["type", "customerId", "customerName", "target", "method", "branchId"],
  });
  // The admin may be looking at a closed branch's records: ask for an open one.
  const closedBranch = branches.find((b) => b.id === branchId && b.closedAt);

  // Until the branches are known, an admin could file the entry in none.
  const branchUnknown = isAgencyAdmin(user) && !knownBranches;

  const income = type === "income";
  const [phone, setPhone] = useState<string | null>(null);
  // A customer's unpaid bookings, or one booking by the number on its receipt: any branch may receive its money.
  const [typed, setTyped] = useState("");
  /** The number last searched: "" while another one is being typed. */
  const [reference, setReference] = useState("");
  const about = customerId !== "" ? { customerId } : reference !== "" ? { reference } : null;
  const asking = income && about !== null;
  const debtQuery = useDebts(about ?? {}, asking);
  const debts: Debt[] = (asking && debtQuery.data) || NO_DEBTS;
  const debt = debts.find((d) => d.id === target);
  // Until the unpaid bookings are known, a payment could be recorded apart from its booking.
  const unknown = asking && debtQuery.data === undefined;
  const home = user.branchId ?? branchId;
  const elsewhere = debt?.branch && home && debt.branch.id !== home ? debt.branch.name : null;

  // Each of these changes which fields are asked for, so earlier messages no longer apply.
  const changeType = (next: TransactionType) => {
    clearErrors();
    setValue("type", next, { shouldDirty: true });
    setValue("category", next === "income" ? "other_income" : "", { shouldDirty: true });
    setValue("target", "", { shouldDirty: true });
    setValue("waiting", false, { shouldDirty: true });
  };
  const linkCustomer = (id: string, name: string, phone: string | null) => {
    clearErrors();
    setPhone(phone);
    setValue("customerId", id, { shouldDirty: true });
    setValue("customerName", name, { shouldDirty: true });
    setValue("target", "", { shouldDirty: true });
    setTyped("");
    setReference("");
  };
  const search = (number: string) => {
    clearErrors();
    setValue("target", "", { shouldDirty: true });
    setReference(number);
  };
  const number = typed.trim().toUpperCase();

  const onSubmit = handleSubmit(async (v) => {
    const result = await run(
      async (save): Promise<Receipt | null> =>
        debt
          ? (await save.post<WithReceipt>(paymentEndpoint(debt), { direction: "payment", amount: Number(v.amount), method: v.method, note: v.notes }))
              .receipt
          : save.post<Receipt>("/finance", {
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
      { success: income ? undefined : t("saved"), invalidate: FINANCE_KEYS },
    );
    // Money received: the window then says it was saved, with the receipt.
    if (income && result.ok && result.data) {
      const about = debt ?? (v.customerId ? { customerName: v.customerName, phone } : { customerName: "", phone: undefined });
      onReceived({ receipt: result.data, customerName: about.customerName, phone: about.phone });
    } else if (result.over) onDone();
  });

  return (
    <form
      onSubmit={(e) => {
        // A number typed but not searched: found first, or the money would be recorded apart from that booking.
        if (income && customerId === "" && number !== "" && number !== reference) {
          e.preventDefault();
          return search(number);
        }
        return onSubmit(e);
      }}
      noValidate
      className="space-y-4"
    >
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
            onNameChange={(name) => setValue("customerName", name, { shouldDirty: true, shouldValidate: formState.isSubmitted })}
            onPick={(customer) => linkCustomer(customer.id, customer.name, customer.phone)}
            onUnlink={() => linkCustomer("", customerName, null)}
            hint={t("customerHint")}
            linkedHint={t("customerLinked")}
          />
          {customerId === "" && (
            <FindBooking
              value={typed}
              onChange={(text) => {
                setTyped(text);
                // What was found is about another number.
                if (reference !== "") search("");
              }}
              onFind={() => search(number)}
            />
          )}
          {unknown &&
            (debtQuery.isError && !debtQuery.isFetching ? (
              <div
                role="alert"
                className="flex flex-wrap items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
              >
                <p className="min-w-48 flex-1">{t("debtsFailed")}</p>
                <Button type="button" size="sm" variant="outline" onClick={() => void debtQuery.refetch()}>
                  {common("saving.again")}
                </Button>
              </div>
            ) : (
              <Skeleton className="h-16 w-full" />
            ))}
          {asking && reference !== "" && debtQuery.data?.length === 0 && (
            <p role="status" className="text-sm text-orange-700">
              {t("notFound", { reference: isolated(reference) })}
            </p>
          )}
          {debts.length > 0 && <DebtChoice control={control} debts={debts} home={home} onChoose={() => clearErrors()} />}
        </>
      ) : (
        <TextField control={control} name="supplierName" label={t("supplier")} placeholder={t("supplierHint")} maxLength={200} />
      )}

      {!debt && (
        <SelectField
          control={control}
          name="category"
          required
          label={t("category")}
          placeholder={t("chooseCategory")}
          options={options("transactionCategory", categories(type))}
        />
      )}

      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
        <TextField
          control={control}
          name="amount"
          required
          label={t("amount")}
          amount="words"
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

      {/* A booking's money follows the person; any other entry is filed in the branch chosen here, or where an admin's till is open. */}
      {method === "Cash" && <CashNotice filedIn={debt || (isAgencyAdmin(user) && !branchId) ? undefined : branchId || null} />}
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
                className="size-4 accent-gray-800"
              />
              {t("waiting")}
            </label>
          )}
        />
      )}

      {!debt && (
        <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
          <TextField control={control} name="date" required label={t("date")} type="date" max={businessToday()} />
          <TextField control={control} name="ref" label={t("ref")} maxLength={100} dir="ltr" autoComplete="off" />
        </div>
      )}
      <TextField
        control={control}
        name="notes"
        required={!debt}
        label={debt ? t("debtNote") : t("notes")}
        placeholder={debt ? undefined : t("notesHint")}
        maxLength={1000}
        autoComplete="off"
      />
      {!debt && branchesError && branches.length === 0 && <ReadFailed error={branchesError}>{t("branchesFailed")}</ReadFailed>}
      {!debt && (openBranches.length > 1 || closedBranch) && (
        <SelectField
          control={control}
          name="branchId"
          required
          label={t("branch")}
          placeholder={t("chooseBranch")}
          options={openBranches.map((b) => ({ value: b.id, label: b.name }))}
          description={closedBranch && t("closedBranch", { name: closedBranch.name })}
        />
      )}
      {debt && (
        <p className="text-xs text-muted-foreground">
          {t("debtHelp")} {elsewhere && t("elsewhereHelp", { name: isolated(elsewhere) })}
        </p>
      )}

      <DialogFooter>
        <DialogCancel>{common("back")}</DialogCancel>
        <Button type="submit" disabled={formState.isSubmitting || unknown || (!debt && branchUnknown)}>
          {formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden />}
          {debt ? t("submitDebt") : t("submit")}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Transfers may be on their way; cash is in hand and cheques always wait. */
const canWait = ({ type, method }: Pick<TransactionFormValues, "type" | "method">) => type === "income" && method !== "Cash" && method !== "Cheque";

/** The booking on a receipt, by its number: the customer may have no file, or have booked in another branch. */
function FindBooking({ value, onChange, onFind }: { value: string; onChange: (value: string) => void; onFind: () => void }) {
  const t = useTranslations("finance.form");
  const id = useId();
  return (
    <Field>
      <FieldLabel htmlFor={id}>{t("byNumber")}</FieldLabel>
      <div className="flex gap-2">
        <Input
          id={id}
          dir="ltr"
          value={value}
          maxLength={30}
          autoComplete="off"
          placeholder="B-2026-0001"
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault(); // searches instead of recording the entry
            onFind();
          }}
        />
        <Button type="button" variant="outline" className="h-10" disabled={value.trim() === ""} onClick={onFind}>
          <Search aria-hidden /> {t("find")}
        </Button>
      </div>
      <FieldDescription>{t("byNumberHelp")}</FieldDescription>
    </Field>
  );
}

/** Which unpaid booking the money is for, or something else. Nothing is preselected. */
function DebtChoice({
  control,
  debts,
  home,
  onChoose,
}: {
  control: Control<TransactionFormValues>;
  debts: Debt[];
  /** The branch of the person: a booking of another one says so. */
  home: string;
  onChoose: () => void;
}) {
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
              field.value === value ? "border-gray-800 bg-gray-100" : "hover:bg-muted",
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
              className="accent-gray-800"
            />
            <span className="min-w-0 flex-1">
              <span className="font-bold">{label}</span>
              {hint && <span className="block truncate text-xs text-muted-foreground">{hint}</span>}
              {debt?.branch && home && debt.branch.id !== home && (
                <span className="block text-xs font-medium text-blue-800">{t("ofBranch", { name: isolated(debt.branch.name) })}</span>
              )}
              {debt && <DueLines late={debt.late} next={debt.next} remaining={debt.remaining} className="max-w-none" />}
            </span>
            {debt && <span className="shrink-0 font-bold text-gray-900">{money(debt.remaining)}</span>}
          </label>
        );
        return (
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">{t("target")}</legend>
            {debts.map((d) =>
              option(
                d.id,
                `${d.bookingType ? labels(`bookingType.${d.bookingType}`) : finance("umrah")} ${d.reference}`,
                [d.customerName, d.title].filter(Boolean).join(" · "),
                d,
              ),
            )}
            {option(OTHER, t("other"), t("otherHint"))}
            <FieldError errors={[fieldState.error]} />
          </fieldset>
        );
      }}
    />
  );
}
