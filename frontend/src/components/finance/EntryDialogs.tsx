"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { SelectField } from "@/components/form/SelectField";
import { TextField } from "@/components/form/TextField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api } from "@/lib/api/client";
import { useApiAction } from "@/lib/api/queries";
import type { LedgerEntry } from "@/lib/api/types";
import { categoryOptions, toEditValues, transactionEditSchema, voidSchema, type TransactionEditValues } from "@/lib/forms/finance";
import { formatMoney } from "@/lib/format";
import { TRANSACTION_CATEGORY_LABELS } from "@/lib/labels";
import { FINANCE_KEYS } from "./finance-utils";

/** Dialogs acting on one ledger entry: correct it, void it, or record what the bank did. */

interface DialogProps {
  entry: LedgerEntry | null;
  onClose: () => void;
}
type FormProps = { entry: LedgerEntry; onDone: () => void };

/** Corrects an entry's description. A wrong amount is voided and entered again. */
export function EditEntryDialog({ entry, onClose }: DialogProps) {
  return (
    <Dialog open={entry !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">{entry && <EditForm key={entry.id} entry={entry} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

function EditForm({ entry, onDone }: FormProps) {
  const run = useApiAction();
  const { control, handleSubmit, formState } = useForm<TransactionEditValues>({
    resolver: zodResolver(transactionEditSchema),
    defaultValues: toEditValues(entry),
  });

  const onSubmit = handleSubmit(async (values) => {
    const result = await run(() => api.patch(`/finance/${entry.id}`, values), { success: "تم حفظ التصحيح", invalidate: FINANCE_KEYS });
    if (result.ok) onDone();
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>تصحيح بيانات السند {entry.reference}</DialogTitle>
        <DialogDescription>
          {formatMoney(entry.amount)} بتاريخ {entry.date}. المبلغ والتاريخ لا يتغيران: إن كان فيهما خطأ، تُلغى الحركة وتُسجل من جديد.
        </DialogDescription>
      </DialogHeader>
      <SelectField control={control} name="category" label="التصنيف" options={categoryOptions(entry.type)} />
      {entry.type === "expense" && <TextField control={control} name="supplierName" label="المورد أو جهة الصرف (اختياري)" maxLength={200} />}
      <TextField control={control} name="ref" label="رقم الفاتورة أو الشيك (اختياري)" maxLength={100} dir="ltr" />
      <TextField control={control} name="notes" label="البيان" maxLength={1000} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          رجوع
        </Button>
        <Button type="submit" disabled={formState.isSubmitting}>
          {formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden />} حفظ
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Voids an entry with a reason: it stays in the list but no longer counts. */
export function VoidEntryDialog({ entry, onClose }: DialogProps) {
  return (
    <Dialog open={entry !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">{entry && <VoidForm key={entry.id} entry={entry} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

function VoidForm({ entry, onDone }: FormProps) {
  const run = useApiAction();
  const { control, handleSubmit, formState } = useForm({ resolver: zodResolver(voidSchema), defaultValues: { reason: "" } });

  const onSubmit = handleSubmit(async (values) => {
    const result = await run(() => api.post(`/finance/${entry.id}/void`, values), {
      success: `تم إلغاء الحركة ${entry.reference}`,
      invalidate: FINANCE_KEYS,
    });
    if (result.ok) onDone();
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>إلغاء الحركة {entry.reference}؟</DialogTitle>
        <DialogDescription>
          {TRANSACTION_CATEGORY_LABELS[entry.category]}، {formatMoney(entry.amount)}. تبقى الحركة في السجل مشطوبة مع السبب، ولا تُحسب في الأرصدة. لا
          يمكن التراجع عن الإلغاء.
        </DialogDescription>
      </DialogHeader>
      <TextField
        control={control}
        name="reason"
        label="سبب الإلغاء"
        placeholder="مثال: سُجلت مرتين"
        maxLength={500}
        data-autofocus
        autoComplete="off"
      />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          رجوع
        </Button>
        <Button type="submit" variant="destructive" disabled={formState.isSubmitting}>
          {formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden />} إلغاء الحركة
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
  const run = useApiAction();
  const { control, handleSubmit, formState } = useForm({ defaultValues: { note: "" } });

  const settle = (outcome: "confirmed" | "bounced") =>
    handleSubmit(async ({ note }) => {
      const result = await run(() => api.post(`/finance/${entry.id}/settle`, { outcome, note }), {
        success: outcome === "confirmed" ? "تم تأكيد التحصيل" : "سُجل أن المبلغ لم يُحصّل",
        invalidate: FINANCE_KEYS,
      });
      if (result.ok) onDone();
    });

  return (
    // Enter does nothing on purpose: staff must choose one of the two answers.
    <form noValidate className="space-y-4" onSubmit={(e) => e.preventDefault()}>
      <DialogHeader>
        <DialogTitle>نتيجة تحصيل {formatMoney(entry.amount)}</DialogTitle>
        <DialogDescription>{[entry.customer?.name, entry.notes].filter(Boolean).join(" · ") || entry.reference}</DialogDescription>
      </DialogHeader>
      <ul className="space-y-1 rounded-lg bg-muted p-3 text-xs text-muted-foreground">
        <li>تم التحصيل: يُضاف المبلغ إلى الرصيد بتاريخ اليوم.</li>
        <li>مرفوض من البنك: لا يُحسب المبلغ{entry.source === "manual" ? "." : `، ويعود ديناً على الحجز ${entry.ref ?? ""}.`}</li>
      </ul>
      <TextField control={control} name="note" label="ملاحظة (اختياري)" placeholder="مثال: رصيد غير كافٍ" maxLength={500} autoComplete="off" />
      <DialogFooter>
        <Button type="button" variant="destructive" disabled={formState.isSubmitting} onClick={settle("bounced")}>
          مرفوض من البنك
        </Button>
        <Button type="button" disabled={formState.isSubmitting} onClick={settle("confirmed")}>
          {formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden />} تم التحصيل
        </Button>
      </DialogFooter>
    </form>
  );
}
