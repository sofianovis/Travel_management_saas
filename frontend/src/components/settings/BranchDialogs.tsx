"use client";

import { useState } from "react";
import { useTranslations } from "use-intl";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { Latest } from "@/components/form/Latest";
import { TextField } from "@/components/form/TextField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogCancel, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useTyped } from "@/components/ui/window-guard";
import { api } from "@/lib/api/client";
import { useApiAction } from "@/lib/api/queries";
import type { BranchRow } from "@/lib/api/types";
import { branchSchema, toBranchValues } from "@/lib/forms/settings";
import { editOf } from "@/lib/saving/edit";
import type { Save } from "@/lib/saving/save";
import { latestOf, TEAM_KEYS } from "./settings-utils";

/** Adds a branch, or edits `branch`. */
export function BranchFormDialog({ open, branch, onClose }: { open: boolean; branch: BranchRow | null; onClose: () => void }) {
  const t = useTranslations("settings.branches");
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-md">
        {open && branch && (
          <Latest title={t("edit", { name: branch.name })} read={() => latestOf("/settings/branches", branch)}>
            {(latest) => <BranchForm branch={latest} onDone={onClose} />}
          </Latest>
        )}
        {open && !branch && <BranchForm branch={null} onDone={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function BranchForm({ branch, onDone }: { branch: BranchRow | null; onDone: () => void }) {
  const t = useTranslations("settings.branches");
  const common = useTranslations("common");
  const run = useApiAction();
  const { control, handleSubmit, formState } = useForm({ resolver: zodResolver(branchSchema), defaultValues: toBranchValues(branch) });
  useTyped(formState.isDirty, formState.isSubmitting);

  const onSubmit = handleSubmit(async (values) => {
    const names = { name: t("name"), address: t("addressOptional"), phone: t("phoneOptional") };
    const send = (save: Save) =>
      branch
        ? save.edit(`/settings/branches/${branch.id}`, editOf(toBranchValues(branch), values, branch), names)
        : save.post("/settings/branches", values);
    const result = await run(send, { success: branch ? t("saved") : t("added"), invalidate: TEAM_KEYS });
    if (result.over) onDone();
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>{branch ? t("edit", { name: branch.name }) : t("add")}</DialogTitle>
        <DialogDescription>{t("formHelp")}</DialogDescription>
      </DialogHeader>
      <TextField control={control} name="name" required label={t("name")} maxLength={100} autoComplete="off" />
      <TextField control={control} name="address" label={t("addressOptional")} maxLength={300} autoComplete="off" />
      <TextField control={control} name="phone" label={t("phoneOptional")} type="tel" dir="ltr" maxLength={20} autoComplete="off" />
      <DialogFooter>
        <DialogCancel>{common("back")}</DialogCancel>
        <Button type="submit" disabled={formState.isSubmitting}>
          {formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden />} {t("save")}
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
  const t = useTranslations("settings.branches");
  const common = useTranslations("common");
  const run = useApiAction();
  const [busy, setBusy] = useState(false);
  const blocked = branch.activeStaff > 0;

  const confirm = async () => {
    setBusy(true);
    const path = `/settings/branches/${branch.id}`;
    const result = await run((save) => (branch.inUse ? save.post(`${path}/close`) : api.del(path)), {
      success: branch.inUse ? t("closedDone", { name: branch.name }) : t("deletedDone", { name: branch.name }),
      invalidate: TEAM_KEYS,
    });
    setBusy(false);
    if (result.over) onDone();
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t(branch.inUse ? "closeTitle" : "deleteTitle", { name: branch.name })}</DialogTitle>
        <DialogDescription>
          {blocked ? t("blocked", { count: branch.activeStaff }) : branch.inUse ? t("closeHelp") : t("deleteHelp")}
        </DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <DialogCancel>{common("back")}</DialogCancel>
        {!blocked && (
          <Button type="button" variant="destructive" disabled={busy} onClick={() => void confirm()}>
            {busy && <Loader2 className="animate-spin" aria-hidden />} {branch.inUse ? t("submitClose") : t("submitDelete")}
          </Button>
        )}
      </DialogFooter>
    </>
  );
}
