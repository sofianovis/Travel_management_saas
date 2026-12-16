"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { TextField } from "@/components/form/TextField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api } from "@/lib/api/client";
import { useApiAction } from "@/lib/api/queries";
import type { BranchRow } from "@/lib/api/types";
import { branchSchema, toBranchValues } from "@/lib/forms/settings";
import { TEAM_KEYS } from "./settings-utils";

/** Adds a branch, or edits `branch`. */
export function BranchFormDialog({ open, branch, onClose }: { open: boolean; branch: BranchRow | null; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-md">{open && <BranchForm branch={branch} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

function BranchForm({ branch, onDone }: { branch: BranchRow | null; onDone: () => void }) {
  const run = useApiAction();
  const { control, handleSubmit, formState } = useForm({ resolver: zodResolver(branchSchema), defaultValues: toBranchValues(branch) });

  const onSubmit = handleSubmit(async (values) => {
    const save = () => (branch ? api.patch(`/settings/branches/${branch.id}`, values) : api.post("/settings/branches", values));
    const result = await run(save, { success: branch ? "تم حفظ الفرع" : "تمت إضافة الفرع", invalidate: TEAM_KEYS });
    if (result.ok) onDone();
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>{branch ? `تعديل ${branch.name}` : "إضافة فرع"}</DialogTitle>
        <DialogDescription>يرى موظفو الفرع حجوزات فرعهم وحركاته المالية فقط.</DialogDescription>
      </DialogHeader>
      <TextField control={control} name="name" label="اسم الفرع" maxLength={100} autoComplete="off" />
      <TextField control={control} name="address" label="العنوان (اختياري)" maxLength={300} autoComplete="off" />
      <TextField control={control} name="phone" label="الهاتف (اختياري)" type="tel" dir="ltr" maxLength={20} autoComplete="off" />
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

/** Closes a branch, or deletes one nothing was ever recorded in. */
export function BranchEndDialog({ branch, onClose }: { branch: BranchRow | null; onClose: () => void }) {
  return (
    <Dialog open={branch !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">{branch && <BranchEnd key={branch.id} branch={branch} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

function BranchEnd({ branch, onDone }: { branch: BranchRow; onDone: () => void }) {
  const run = useApiAction();
  const [busy, setBusy] = useState(false);
  const blocked = branch.activeStaff > 0;

  const confirm = async () => {
    setBusy(true);
    const path = `/settings/branches/${branch.id}`;
    const result = await run(() => (branch.inUse ? api.post(`${path}/close`) : api.del(path)), {
      success: branch.inUse ? `تم إغلاق الفرع «${branch.name}»` : `تم حذف الفرع «${branch.name}»`,
      invalidate: TEAM_KEYS,
    });
    setBusy(false);
    if (result.ok) onDone();
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {branch.inUse ? "إغلاق" : "حذف"} الفرع «{branch.name}»؟
        </DialogTitle>
        <DialogDescription>
          {blocked
            ? `ما زال فيه موظفون (${branch.activeStaff}). انقلهم إلى فرع آخر من تبويب «الموظفون»، ثم أغلقه.`
            : branch.inUse
              ? "تبقى حجوزاته وحركاته باسمه، ولا يُسجل فيه شيء جديد. يمكنك إعادة فتحه في أي وقت."
              : "لم يُسجل في هذا الفرع شيء بعد، فيُحذف نهائياً."}
        </DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          رجوع
        </Button>
        {!blocked && (
          <Button type="button" variant="destructive" disabled={busy} onClick={() => void confirm()}>
            {busy && <Loader2 className="animate-spin" aria-hidden />} {branch.inUse ? "إغلاق الفرع" : "حذف الفرع"}
          </Button>
        )}
      </DialogFooter>
    </>
  );
}
