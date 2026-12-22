"use client";

import { useState } from "react";
import { useTranslations } from "use-intl";
import { Loader2, ShieldOff } from "lucide-react";
import { Button } from "@/components/ui/button";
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
  /** "twoFactor": turning two-step sign-in off for one of its admins. */
  kind: "suspend" | "delete" | "twoFactor";
  agency: AgencySummary;
}

/**
 * Confirms what locks an agency out: suspending it, or deleting it with all
 * its data; and what lets a locked-out admin back in (two-step sign-in off).
 */
export function AgencyConfirmDialog({ confirm, onClose }: { confirm: AgencyConfirm | null; onClose: () => void }) {
  return (
    <AlertDialog open={confirm !== null} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        {confirm?.kind === "twoFactor" ? (
          <TwoFactorContent agency={confirm.agency} onClose={onClose} />
        ) : (
          confirm && <Content confirm={confirm} onClose={onClose} />
        )}
      </AlertDialogContent>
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

/**
 * For an admin who lost both phone and recovery codes, once the platform
 * admin has checked who is calling. One button per admin who has it on.
 */
function TwoFactorContent({ agency, onClose }: { agency: AgencySummary; onClose: () => void }) {
  const t = useTranslations("platform");
  const common = useTranslations("common");
  const run = useApiAction();
  const [busy, setBusy] = useState<string | null>(null);
  const name = agency.settings?.agencyName || agency.name;
  const admins = agency.users.filter((user) => user.twoFactorEnabledAt);

  const turnOff = async (user: AgencySummary["users"][number]) => {
    setBusy(user.id);
    const result = await run(() => api.post(`/system-admin/agencies/${agency.id}/admins/${user.id}/two-factor/reset`), {
      success: t("confirm.twoFactorDone", { name: user.name }),
      invalidate: [queryKeys.agencies],
    });
    setBusy(null);
    // The list here is the one read when the dialog opened: done, it closes.
    if (result.ok) onClose();
  };

  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>{t("confirm.twoFactorTitle", { name })}</AlertDialogTitle>
        <AlertDialogDescription>{t("confirm.twoFactorText")}</AlertDialogDescription>
      </AlertDialogHeader>
      <ul className="divide-y rounded-xl border">
        {admins.map((user) => (
          <li key={user.id} className="flex items-center justify-between gap-3 p-3">
            <div className="min-w-0">
              <p className="font-bold">{user.name}</p>
              <p className="truncate text-xs text-muted-foreground">
                <bdi dir="ltr">{user.email}</bdi>
              </p>
            </div>
            <Button type="button" variant="destructive" size="sm" disabled={busy !== null} onClick={() => void turnOff(user)}>
              {busy === user.id ? <Loader2 className="animate-spin" aria-hidden /> : <ShieldOff aria-hidden />} {t("confirm.twoFactorOff")}
            </Button>
          </li>
        ))}
      </ul>
      <AlertDialogFooter>
        <AlertDialogCancel>{common("back")}</AlertDialogCancel>
      </AlertDialogFooter>
    </>
  );
}
