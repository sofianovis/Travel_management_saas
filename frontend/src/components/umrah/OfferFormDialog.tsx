"use client";

import { useFieldArray, useForm, useWatch, type Control, type UseFormSetValue } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle, Loader2, Plus } from "lucide-react";
import { useTranslations } from "use-intl";
import { Latest } from "@/components/form/Latest";
import { TextAreaField } from "@/components/form/TextAreaField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup, FieldLegend, FieldSet } from "@/components/ui/field";
import { api } from "@/lib/api/client";
import { queryKeys, useApiAction } from "@/lib/api/queries";
import type { UmrahPackageDetail } from "@/lib/api/types";
import { MAX_DAYS, offerSchema, packageDays, toOfferFormValues, toOfferPayload, type OfferFormValues } from "@/lib/forms/umrah-offer";
import { isolated } from "@/lib/format";
import { editOf } from "@/lib/saving/edit";
import { dateOfDay, linesOf } from "@/lib/umrah/offer";

/** Edits what a programme offers: its days, and what the price covers or not. */
export function OfferFormDialog({ pkg, open, onClose }: { pkg: UmrahPackageDetail; open: boolean; onClose: () => void }) {
  const t = useTranslations("umrah.offer");
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        // A click outside must not discard typed text.
        onInteractOutside={(e) => e.preventDefault()}
        className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl"
      >
        {open && (
          <Latest title={t("form.title")} read={() => api.get<UmrahPackageDetail>(`/umrah/${pkg.id}`)}>
            {(latest) => <OfferForm pkg={latest} onDone={onClose} />}
          </Latest>
        )}
      </DialogContent>
    </Dialog>
  );
}

function OfferForm({ pkg, onDone }: { pkg: UmrahPackageDetail; onDone: () => void }) {
  const t = useTranslations("umrah.offer");
  const common = useTranslations("common");
  const run = useApiAction();
  const length = packageDays(pkg);
  const { control, handleSubmit, formState, setValue } = useForm({
    resolver: zodResolver(offerSchema(length)),
    defaultValues: toOfferFormValues(pkg),
    mode: "onTouched",
  });
  const { fields, append } = useFieldArray({ control, name: "days" });

  const onSubmit = handleSubmit(async (values) => {
    const edit = editOf(toOfferPayload(toOfferFormValues(pkg)), toOfferPayload(values), pkg);
    const names = {
      days: { label: t("days"), text: null },
      included: { label: t("included"), text: null },
      excluded: { label: t("excluded"), text: null },
    };
    const result = await run((save) => save.edit(`/umrah/${pkg.id}`, edit, names), {
      success: t("form.saved"),
      invalidate: [queryKeys.umrah],
      fallback: t("form.saveFailed"),
    });
    // On a refusal the dialog stays open with what was typed.
    if (result.over) onDone();
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogHeader className="shrink-0 border-b bg-muted/50 p-6 pe-12">
        <DialogTitle className="text-xl font-bold">{t("form.title")}</DialogTitle>
        <DialogDescription className="text-xs">{t("form.description")}</DialogDescription>
      </DialogHeader>

      <div className="relative min-h-0 flex-1 overflow-y-auto p-6">
        <FieldGroup>
          <FieldSet>
            <FieldLegend>{t("days")}</FieldLegend>
            <p className="text-xs text-muted-foreground">{t("form.daysHelp")}</p>
            {fields.map((field, index) => {
              const date = dateOfDay(pkg.departure, index + 1);
              const day = t("day", { day: index + 1 });
              return (
                <TextAreaField
                  key={field.id}
                  control={control}
                  name={`days.${index}.details`}
                  label={date ? `${day} · ${isolated(date)}` : day}
                  rows={1}
                  className="min-h-10"
                />
              );
            })}
            {/* With both dates known, the trip already has all its days. */}
            {length === null && fields.length < MAX_DAYS && (
              <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => append({ details: "" })}>
                <Plus aria-hidden /> {t("form.addDay")}
              </Button>
            )}
          </FieldSet>
          <ServicesField control={control} setValue={setValue} name="included" suggested={SUGGESTED.included} />
          <ServicesField control={control} setValue={setValue} name="excluded" suggested={SUGGESTED.excluded} />
        </FieldGroup>
      </div>

      <DialogFooter className="m-0 shrink-0 border-t bg-card p-4">
        <Button type="button" variant="outline" onClick={onDone}>
          {common("cancel")}
        </Button>
        <Button type="submit" disabled={formState.isSubmitting}>
          {formState.isSubmitting ? <Loader2 className="animate-spin" aria-hidden /> : <CheckCircle aria-hidden />}
          {common("saveChanges")}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** What most programmes cover or leave out, added with one click in the language of the page. */
const SUGGESTED = {
  included: ["visa", "flight", "hotels", "transport", "guide", "visits", "insurance", "zamzam"],
  excluded: ["meals", "personal", "baggage", "passport", "toAirport"],
} as const;
type Suggestion = (typeof SUGGESTED)[keyof typeof SUGGESTED][number];

function ServicesField({
  control,
  setValue,
  name,
  suggested,
}: {
  control: Control<OfferFormValues>;
  setValue: UseFormSetValue<OfferFormValues>;
  name: "included" | "excluded";
  suggested: readonly Suggestion[];
}) {
  const t = useTranslations("umrah.offer");
  const lines = linesOf(useWatch({ control, name }));
  const left = suggested.map((key) => t(`suggested.${key}`)).filter((text) => !lines.includes(text));
  return (
    <div className="space-y-2">
      <TextAreaField control={control} name={name} label={t(name)} description={t("form.listHelp")} rows={3} />
      {left.length > 0 && (
        <div role="group" aria-label={t("form.suggestions")} className="flex flex-wrap gap-1.5">
          {left.map((text) => (
            <Button
              key={text}
              type="button"
              variant="outline"
              size="xs"
              onClick={() => setValue(name, [...lines, text].join("\n"), { shouldDirty: true, shouldValidate: true })}
            >
              <Plus aria-hidden /> {text}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
