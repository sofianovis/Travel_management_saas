"use client";

import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { api } from "@/lib/api/client";
import { queryKeys, useApiAction } from "@/lib/api/queries";
import type { AgencySummary } from "@/lib/api/types";

export interface AgencyConfirm {
  kind: "suspend" | "delete";
  agency: AgencySummary;
}

/** Confirms what locks an agency out: suspending it, or deleting it with all its data. */
export function AgencyConfirmDialog({ confirm, onClose }: { confirm: AgencyConfirm | null; onClose: () => void }) {
  return (
    <AlertDialog open={confirm !== null} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>{confirm && <Content confirm={confirm} onClose={onClose} />}</AlertDialogContent>
    </AlertDialog>
  );
}

function Content({ confirm: { kind, agency }, onClose }: { confirm: AgencyConfirm; onClose: () => void }) {
  const run = useApiAction();
  const [busy, setBusy] = useState(false);
  const name = agency.settings?.agencyName || agency.name;
  const url = `/system-admin/agencies/${agency.id}`;
  const deleting = kind === "delete";

  const proceed = async () => {
    setBusy(true);
    await run(() => (deleting ? api.del(url) : api.patch(`${url}/status`, { isActive: false })), {
      success: deleting ? `تم حذف ${name}` : `تم إيقاف ${name}`,
      invalidate: [queryKeys.agencies],
    });
    setBusy(false);
    onClose();
  };

  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>
          {deleting ? "حذف" : "إيقاف"} {name}؟
        </AlertDialogTitle>
        <AlertDialogDescription>
          {deleting
            ? "الحذف نهائي ويشمل كل بيانات الوكالة: الحسابات والعملاء والحجوزات والحركات المالية والملفات. لا يمكن التراجع عنه."
            : "لن يتمكن موظفو الوكالة من الدخول حتى تعيد تفعيلها. بياناتها تبقى محفوظة."}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>رجوع</AlertDialogCancel>
        <AlertDialogAction
          variant="destructive"
          disabled={busy}
          onClick={(e) => {
            // Keep the dialog open until the API answers.
            e.preventDefault();
            void proceed();
          }}
        >
          {deleting ? "حذف نهائي" : "إيقاف"}
        </AlertDialogAction>
      </AlertDialogFooter>
    </>
  );
}
