"use client";

import { useTranslations } from "use-intl";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { Latest } from "@/components/form/Latest";
import { SelectField } from "@/components/form/SelectField";
import { TextField } from "@/components/form/TextField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogCancel, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useTyped } from "@/components/ui/window-guard";
import { api } from "@/lib/api/client";
import { useApiAction } from "@/lib/api/queries";
import type { LedgerEntry, TransactionCategory } from "@/lib/api/types";
import { categoriesOf, toEditValues, transactionEditSchema, voidSchema, type TransactionEditValues } from "@/lib/forms/finance";
import { isolated, isolatedDay } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { useOptions } from "@/lib/i18n/use-options";
import { useNotes } from "@/lib/notes";
import { editOf } from "@/lib/saving/edit";
import type { FieldNames } from "@/lib/saving/save";
import { FINANCE_KEYS } from "./finance-utils";

/** Dialogs acting on one ledger entry: correct it, void it, or record what the bank did. */

interface DialogProps {
  entry: LedgerEntry | null;
  onClose: () => void;
}
type FormProps = { entry: LedgerEntry; onDone: () => void };

/** Corrects an entry's description. A wrong amount is voided and entered again. */
export function EditEntryDialog({ entry, onClose }: DialogProps) {
  const t = useTranslations("finance.edit");
  return (
    <Dialog open={entry !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        {entry && (
          <Latest key={entry.id} title={t("title", { reference: entry.reference })} read={() => api.get<LedgerEntry>(`/finance/${entry.id}`)}>
            {(latest) => <EditForm entry={latest} onDone={onClose} />}
          </Latest>
        )}
      </DialogContent>
    </Dialog>
  );
}

function EditForm({ entry, onDone }: FormProps) {
  const t = useTranslations("finance.edit");
  const common = useTranslations("common");
  const form = useTranslations("finance.form");
  const labels = useTranslations("labels");
  const options = useOptions();
  const money = useMoney();
  const run = useApiAction();
  const { control, handleSubmit, formState } = useForm<TransactionEditValues>({
    resolver: zodResolver(transactionEditSchema),
    defaultValues: toEditValues(entry),
  });
  useTyped(formState.isDirty, formState.isSubmitting);

  const names: FieldNames = {
    category: { label: form("category"), text: (value) => labels(`transactionCategory.${value as TransactionCategory}`) },
    supplierName: form("supplier"),
    ref: form("ref"),
    notes: form("notes"),
  };

  const onSubmit = handleSubmit(async (values) => {
    const edit = editOf(toEditValues(entry), values, entry);
    const result = await run((save) => save.edit(`/finance/${entry.id}`, edit, names), { success: t("saved"), invalidate: FINANCE_KEYS });
    if (result.over) onDone();
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>{t("title", { reference: entry.reference })}</DialogTitle>
        <DialogDescription>{t("description", { amount: money(entry.amount), date: isolatedDay(entry.date) })}</DialogDescription>
      </DialogHeader>
      <SelectField control={control} name="category" label={form("category")} options={options("transactionCategory", categoriesOf(entry.type))} />
      {entry.type === "expense" && <TextField control={control} name="supplierName" label={form("supplier")} maxLength={200} />}
      <TextField control={control} name="ref" label={form("ref")} maxLength={100} dir="ltr" />
      <TextField control={control} name="notes" required label={form("notes")} maxLength={1000} />
      <DialogFooter>
        <DialogCancel>{common("back")}</DialogCancel>
        <Button type="submit" disabled={formState.isSubmitting}>
          {formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden />} {t("submit")}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Voids an entry with a reason: it stays in the list but no longer counts. A customer's payment is then owed again. */
export function VoidEntryDialog({ entry, onClose }: DialogProps) {
  return (
    <Dialog open={entry !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">{entry && <VoidForm key={entry.id} entry={entry} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

function VoidForm({ entry, onDone }: FormProps) {
  const t = useTranslations("finance.void");
  const common = useTranslations("common");
  const labels = useTranslations("labels");
  const money = useMoney();
  const run = useApiAction();
  const { control, handleSubmit, formState } = useForm({ resolver: zodResolver(voidSchema), defaultValues: { reason: "" } });
  useTyped(formState.isDirty, formState.isSubmitting);

  const onSubmit = handleSubmit(async (values) => {
    const result = await run((save) => save.post(`/finance/${entry.id}/void`, values), {
      success: t("done", { reference: entry.reference }),
      invalidate: FINANCE_KEYS,
    });
    if (result.over) onDone();
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>{t("title", { reference: entry.reference })}</DialogTitle>
        <DialogDescription>
          {entry.source === "manual"
            ? t("description", { category: labels(`transactionCategory.${entry.category}`), amount: money(entry.amount) })
            : t("payment", { amount: money(entry.amount), reference: isolated(entry.ref ?? "") })}
        </DialogDescription>
      </DialogHeader>
      <TextField
        control={control}
        name="reason"
        required
        label={t("reason")}
        placeholder={t("reasonHint")}
        maxLength={500}
        data-autofocus
        autoComplete="off"
      />
      <DialogFooter>
        <DialogCancel>{common("back")}</DialogCancel>
        <Button type="submit" variant="destructive" disabled={formState.isSubmitting}>
          {formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden />} {t("submit")}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** What the bank did with a pending cheque or transfer. */
export function SettleEntryDialog({ entry, onClose }: DialogProps) {
  return (
    <Dialog open={entry !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">{entry && <SettleForm key={entry.id} entry={entry} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

function SettleForm({ entry, onDone }: FormProps) {
  const t = useTranslations("finance.settle");
  const notes = useNotes()(entry);
  const money = useMoney();
  const run = useApiAction();
  const { control, handleSubmit, formState } = useForm({ defaultValues: { note: "" } });
  useTyped(formState.isDirty, formState.isSubmitting);

  const settle = (outcome: "confirmed" | "bounced") =>
    handleSubmit(async ({ note }) => {
      const result = await run((save) => save.post(`/finance/${entry.id}/settle`, { outcome, note }), {
        success: outcome === "confirmed" ? t("confirmedDone") : t("bouncedDone"),
        invalidate: FINANCE_KEYS,
      });
      if (result.over) onDone();
    });

  return (
    // Enter does nothing on purpose: staff must choose one of the two answers.
    <form noValidate className="space-y-4" onSubmit={(e) => e.preventDefault()}>
      <DialogHeader>
        <DialogTitle>{t("title", { amount: money(entry.amount) })}</DialogTitle>
        <DialogDescription>{[entry.customer?.name, notes].filter(Boolean).join(" · ") || entry.reference}</DialogDescription>
      </DialogHeader>
      <ul className="space-y-1 rounded-lg bg-muted p-3 text-xs text-muted-foreground">
        <li>{t("helpDone")}</li>
        <li>{entry.source === "manual" ? t("helpBounced") : t("helpBouncedBooking", { reference: entry.ref ?? "" })}</li>
      </ul>
      <TextField control={control} name="note" label={t("note")} placeholder={t("noteHint")} maxLength={500} autoComplete="off" />
      <DialogFooter>
        <Button type="button" variant="destructive" disabled={formState.isSubmitting} onClick={settle("bounced")}>
          {t("bounced")}
        </Button>
        <Button type="button" disabled={formState.isSubmitting} onClick={settle("confirmed")}>
          {formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden />} {t("confirmed")}
        </Button>
      </DialogFooter>
    </form>
  );
}
