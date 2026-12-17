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
  const t = useTranslations("platform");
  const common = useTranslations("common");
  const run = useApiAction();
  const [busy, setBusy] = useState(false);
  const name = agency.settings?.agencyName || agency.name;
  const url = `/system-admin/agencies/${agency.id}`;
  const deleting = kind === "delete";

  const proceed = async () => {
    setBusy(true);
    await run(() => (deleting ? api.del(url) : api.patch(`${url}/status`, { isActive: false })), {
      success: deleting ? t("confirm.deleted", { name }) : t("confirm.suspended", { name }),
      invalidate: [queryKeys.agencies],
    });
    setBusy(false);
    onClose();
  };

  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>{deleting ? t("confirm.deleteTitle", { name }) : t("confirm.suspendTitle", { name })}</AlertDialogTitle>
        <AlertDialogDescription>{deleting ? t("confirm.deleteText") : t("confirm.suspendText")}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>{common("back")}</AlertDialogCancel>
        <AlertDialogAction
          variant="destructive"
          disabled={busy}
          onClick={(e) => {
            // Keep the dialog open until the API answers.
            e.preventDefault();
            void proceed();
          }}
        >
          {deleting ? t("delete") : t("suspend")}
        </AlertDialogAction>
      </AlertDialogFooter>
    </>
  );
}
