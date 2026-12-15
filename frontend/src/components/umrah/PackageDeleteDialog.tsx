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
import { useApiAction } from "@/lib/api/queries";
import type { UmrahPackage } from "@/lib/api/types";
import { UMRAH_KEYS } from "./umrah-utils";

/** Confirms deleting a package. The API refuses while it has pilgrims or money kept on it, and says why. */
export function PackageDeleteDialog({ pkg, onClose }: { pkg: Pick<UmrahPackage, "id" | "name"> | null; onClose: () => void }) {
  const run = useApiAction();
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    if (!pkg) return;
    setBusy(true);
    await run(() => api.del(`/umrah/${pkg.id}`), { success: "تم حذف البرنامج", invalidate: UMRAH_KEYS });
    setBusy(false);
    onClose();
  };

  return (
    <AlertDialog open={pkg !== null} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>حذف برنامج {pkg?.name}؟</AlertDialogTitle>
          <AlertDialogDescription>الحذف نهائي، ولا يمكن حذف برنامج ما زال فيه معتمرون أو رسوم إلغاء محتفظ بها.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>رجوع</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={busy}
            onClick={(e) => {
              // Keep the dialog open until the API answers.
              e.preventDefault();
              void remove();
            }}
          >
            حذف
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
