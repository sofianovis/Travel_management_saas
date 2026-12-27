"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useTranslations } from "use-intl";
import { z } from "zod";
import { SelectField } from "@/components/form/SelectField";
import { TextField } from "@/components/form/TextField";
import { useSessionUser } from "@/components/shell/SessionContext";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { isAgencyAdmin, MONEY_KEYS, useApiAction, useBranches } from "@/lib/api/queries";
import { cashSchema } from "@/lib/forms/finance";
import { tr } from "@/lib/i18n/browser";
import { SELECTED_BRANCH_KEY } from "@/lib/session";

/** Opens the caller's till on what is in the drawer now. Staff open it in their own branch; an admin says where. */
export function OpenTillForm({ branchId, onDone }: { /** Proposed to an admin. */ branchId?: string | null; onDone?: () => void }) {
  const t = useTranslations("finance.shift");
  const form = useTranslations("finance.form");
  const run = useApiAction();
  const { data: branches = [] } = useBranches(isAgencyAdmin(useSessionUser()));
  const open = branches.filter((branch) => !branch.closedAt);
  const { control, handleSubmit, formState } = useForm({
    resolver: zodResolver(
      cashSchema(() => tr("finance.shift.startingCash"))
        .extend({ branchId: z.string() })
        .refine((values) => open.length < 2 || open.some((branch) => branch.id === values.branchId), {
          path: ["branchId"],
          error: () => tr("finance.form.chooseBranch"),
        }),
    ),
    defaultValues: { cash: "", branchId: branchId || localStorage.getItem(SELECTED_BRANCH_KEY) || "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    const body = { startingCash: Number(values.cash), branchId: values.branchId };
    const result = await run((save) => save.post("/shifts/open", body), { success: t("openedDone"), invalidate: MONEY_KEYS });
    if (result.over) onDone?.();
  });

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(event) => {
        // Drawn from inside another form (CashNotice), which must not be sent with this one.
        event.stopPropagation();
        void onSubmit(event);
      }}
    >
      {open.length > 1 && (
        <SelectField
          control={control}
          name="branchId"
          label={form("branch")}
          placeholder={form("chooseBranch")}
          options={open.map((branch) => ({ value: branch.id, label: branch.name }))}
        />
      )}
      <TextField
        control={control}
        name="cash"
        label={t("startingLabel")}
        inputMode="decimal"
        dir="ltr"
        placeholder="0"
        autoComplete="off"
        data-autofocus
      />
      <Button type="submit" className="w-full" disabled={formState.isSubmitting}>
        {formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden />} {t("open")}
      </Button>
    </form>
  );
}

/** The same over a window that takes cash: what was typed there stays. */
export function OpenTillDialog({ open, branchId, onClose }: { open: boolean; branchId?: string | null; onClose: () => void }) {
  const t = useTranslations("payments.till");
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="pe-8">{t("open")}</DialogTitle>
          <DialogDescription>{t("openHelp")}</DialogDescription>
        </DialogHeader>
        <OpenTillForm branchId={branchId} onDone={onClose} />
      </DialogContent>
    </Dialog>
  );
}
