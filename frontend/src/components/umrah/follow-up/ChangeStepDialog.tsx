"use client";

import { useId, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";
import { ChoiceButtons } from "@/components/data/ChoiceButtons";
import { DateInput, DateRead } from "@/components/form/DateInput";
import { Button } from "@/components/ui/button";
import { Dialog, DialogCancel, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useTyped } from "@/components/ui/window-guard";
import type { FollowUpStep, Pilgrim, StepState } from "@/lib/api/types";
import { STEP_STATES } from "@/lib/api/values";
import { businessToday, isolated } from "@/lib/format";
import { isUsableDay } from "@/lib/forms/typed";
import { useOptions } from "@/lib/i18n/use-options";
import { replacedBy } from "@/lib/umrah/steps";
import type { StepChange } from "./use-change-step";

/** More names than this are counted. */
const NAMED = 5;

interface ChangeStepProps {
  pilgrims: readonly Pilgrim[];
  /** The step on screen, or all those followed: then staff choose one. */
  steps: readonly FollowUpStep[];
  /** Resolves to false when refused. */
  onChange: (step: FollowUpStep, pilgrimIds: readonly string[], change: StepChange) => Promise<boolean>;
  /** The pilgrims who stay ticked. */
  onTick: (pilgrims: readonly Pilgrim[]) => void;
  onClose: () => void;
}

/** Moves one step of all the pilgrims ticked. What it would replace is said before. */
export function ChangeStepDialog({ open, ...props }: ChangeStepProps & { open: boolean }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && props.onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">{open && <ChangeStep {...props} />}</DialogContent>
    </Dialog>
  );
}

function ChangeStep({ pilgrims, steps, onChange, onTick, onClose }: ChangeStepProps) {
  const t = useTranslations("umrah.followUp");
  const labels = useTranslations("labels");
  const common = useTranslations("common");
  const options = useOptions();
  const [dateId, numberId] = [useId(), useId()];
  const [step, setStep] = useState<FollowUpStep | "">(steps.length === 1 ? steps[0] : "");
  const [state, setState] = useState<StepState | "">("");
  const [typedDate, setDate] = useState("");
  const [typedNumber, setNumber] = useState("");
  const [busy, setBusy] = useState(false);
  useTyped(typedDate !== "" || typedNumber.trim() !== "", busy);

  const today = businessToday();
  // A step to do has no date yet, and each visa has its own number.
  const date = state === "todo" ? "" : typedDate;
  const number = step === "visa" ? "" : typedNumber.trim();
  const future = isUsableDay(date) && date > today;
  const unclear = date !== "" && !isUsableDay(date);
  const replaced = step && state ? replacedBy(pilgrims, step, { state, date, number }) : null;
  const ready = step && state && pilgrims.length > 0 && !future && !unclear && !busy;

  const save = async () => {
    if (!step || !state) return;
    setBusy(true);
    const change: StepChange = { state, ...(date && { date }), ...(number && { number }) };
    const count = pilgrims.length;
    const saved = await onChange(
      step,
      pilgrims.map((p) => p.id),
      change,
    );
    setBusy(false);
    if (!saved) return;
    toast.success(t("bulk.changed", { step: labels(`followUpStep.${step}`), state: labels(`stepState.${state}`), count }));
    onTick([]);
    onClose();
  };

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) void save();
      }}
    >
      <DialogHeader>
        {/* Room for the close button on a phone. */}
        <DialogTitle className="pe-8 leading-snug">
          {steps.length === 1 ? t("bulk.titleOf", { step: labels(`followUpStep.${steps[0]}`) }) : t("bulk.title")}
        </DialogTitle>
        <DialogDescription>
          {pilgrims.length > NAMED ? t("bulk.chosen", { count: pilgrims.length }) : pilgrims.map((p) => isolated(p.name)).join(common("comma"))}
        </DialogDescription>
      </DialogHeader>

      <FieldGroup>
        {steps.length > 1 && (
          <Field>
            <FieldLabel>{t("bulk.step")}</FieldLabel>
            <ChoiceButtons<FollowUpStep | "">
              label={t("bulk.step")}
              options={options("followUpStep", steps)}
              value={step}
              onChange={setStep}
              className="w-full"
            />
          </Field>
        )}
        <Field>
          <FieldLabel>{t("bulk.state")}</FieldLabel>
          <ChoiceButtons<StepState | "">
            label={t("bulk.state")}
            options={options("stepState", STEP_STATES)}
            value={state}
            onChange={setState}
            className="w-full"
          />
        </Field>
        <Field data-invalid={future || unclear || undefined}>
          <FieldLabel htmlFor={dateId}>{t("bulk.date")}</FieldLabel>
          <DateInput
            id={dateId}
            dir="ltr"
            max={today}
            value={date}
            disabled={state === "todo"}
            aria-invalid={future || unclear}
            onChange={setDate}
            className="bg-card"
          />
          <DateRead value={date} />
          {future || unclear ? (
            <FieldError>{future ? t("future") : common("fields.dateNeeded")}</FieldError>
          ) : (
            <FieldDescription>{t(step === "visa" && state === "done" ? "bulk.visaDateHelp" : "bulk.dateHelp")}</FieldDescription>
          )}
        </Field>
        {step === "visa" ? (
          <p className="text-sm text-muted-foreground">{t("bulk.visaNumbers")}</p>
        ) : (
          <Field>
            <FieldLabel htmlFor={numberId}>{t("bulk.number")}</FieldLabel>
            <Input
              id={numberId}
              dir="ltr"
              maxLength={50}
              autoComplete="off"
              value={typedNumber}
              onChange={(e) => setNumber(e.target.value)}
              className="bg-card"
            />
            <FieldDescription>{t("bulk.numberHelp")}</FieldDescription>
          </Field>
        )}
      </FieldGroup>

      {replaced && state && (
        <div role="status" className="space-y-2 rounded-xl border border-orange-200 bg-orange-50 p-3 text-sm text-orange-800 empty:hidden">
          {replaced.undone.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="min-w-0 flex-1 basis-60">{t("bulk.undone", { count: replaced.undone.length, state: labels(`stepState.${state}`) })}</p>
              <Button type="button" variant="outline" size="sm" onClick={() => onTick(pilgrims.filter((p) => !replaced.undone.includes(p)))}>
                {t("bulk.leaveOut")}
              </Button>
            </div>
          )}
          {replaced.dates > 0 && <p>{t("bulk.dates", { count: replaced.dates })}</p>}
          {replaced.numbers > 0 && <p>{t("bulk.numbers", { count: replaced.numbers })}</p>}
        </div>
      )}

      <DialogFooter>
        <DialogCancel />
        <Button type="submit" disabled={!ready}>
          {busy && <Loader2 className="animate-spin" aria-hidden />}
          {t("bulk.apply", { count: pilgrims.length })}
        </Button>
      </DialogFooter>
    </form>
  );
}
