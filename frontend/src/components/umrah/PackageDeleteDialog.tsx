"use client";

import { useState } from "react";
import { useTranslations } from "use-intl";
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

/** Confirms deleting a package nobody is on and no money was ever recorded on; the API refuses the others. */
export function PackageDeleteDialog({ pkg, onClose }: { pkg: Pick<UmrahPackage, "id" | "name"> | null; onClose: () => void }) {
  const t = useTranslations("umrah.delete");
  const common = useTranslations("common");
  const run = useApiAction();
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    if (!pkg) return;
    setBusy(true);
    await run(() => api.del(`/umrah/${pkg.id}`), { success: t("done"), invalidate: UMRAH_KEYS });
    setBusy(false);
    onClose();
  };

  return (
    <AlertDialog open={pkg !== null} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("title", { name: pkg?.name ?? "" })}</AlertDialogTitle>
          <AlertDialogDescription>{t("body")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{common("back")}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={busy}
            onClick={(e) => {
              // Keep the dialog open until the API answers.
              e.preventDefault();
              void remove();
            }}
          >
            {common("delete")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
