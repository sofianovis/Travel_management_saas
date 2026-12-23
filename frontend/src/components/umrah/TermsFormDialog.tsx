"use client";

import { FormProvider, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle, Loader2 } from "lucide-react";
import { useTranslations } from "use-intl";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { api } from "@/lib/api/client";
import { queryKeys, useApiAction } from "@/lib/api/queries";
import type { UmrahPackageDetail } from "@/lib/api/types";
import { termsSchema, toTermsPayload, toTermsValues, type WithTerms } from "@/lib/forms/umrah-terms";
import { TermsFields } from "./TermsFields";

const schema = z.object({ umrahTerms: termsSchema });

/** Edits the payment and cancellation terms of a programme. */
export function TermsFormDialog({ pkg, open, onClose }: { pkg: UmrahPackageDetail; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        // A click outside must not discard typed data.
        onInteractOutside={(e) => e.preventDefault()}
        className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl"
      >
        {open && <TermsForm pkg={pkg} onDone={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function TermsForm({ pkg, onDone }: { pkg: UmrahPackageDetail; onDone: () => void }) {
  const t = useTranslations("umrahTerms.form");
  const common = useTranslations("common");
  const run = useApiAction();
  const form = useForm<WithTerms>({ resolver: zodResolver(schema), defaultValues: { umrahTerms: toTermsValues(pkg.terms) }, mode: "onTouched" });
  const { isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async ({ umrahTerms }) => {
    const result = await run(() => api.patch(`/umrah/${pkg.id}`, { terms: toTermsPayload(umrahTerms) }), {
      success: t("saved"),
      invalidate: [queryKeys.umrah],
      fallback: t("saveFailed"),
    });
    // On a refusal the dialog stays open with what was typed.
    if (result.ok) onDone();
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogHeader className="shrink-0 border-b bg-muted/50 p-6 pe-12">
        <DialogTitle className="text-xl font-bold">{t("title")}</DialogTitle>
        <DialogDescription className="text-xs">{t("description")}</DialogDescription>
      </DialogHeader>

      <div className="relative min-h-0 flex-1 overflow-y-auto p-6">
        <FieldGroup>
          <FormProvider {...form}>
            <TermsFields departure={pkg.departure} />
          </FormProvider>
        </FieldGroup>
      </div>

      <DialogFooter className="m-0 shrink-0 border-t bg-card p-4">
        <Button type="button" variant="outline" onClick={onDone}>
          {common("cancel")}
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? <Loader2 className="animate-spin" aria-hidden /> : <CheckCircle aria-hidden />}
          {common("saveChanges")}
        </Button>
      </DialogFooter>
    </form>
  );
}
