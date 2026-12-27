"use client";

import { useState, type ReactNode } from "react";
import { Search } from "lucide-react";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { FollowUpStep, StepState, UmrahPackageDetail } from "@/lib/api/types";
import { STEP_STATES } from "@/lib/api/values";
import { earliestVisa, stepOf, waitingFor } from "@/lib/umrah/steps";
import { cn } from "cn";
import { STEP_STATE_STYLE } from "../umrah-utils";
import { ChangeStepDialog } from "./ChangeStepDialog";
import { PilgrimDetailsDialog } from "./PilgrimDetails";
import { AllSteps, OneStep, type SaveStep } from "./StepTables";
import { useChangeStep } from "./use-change-step";

const NOBODY: ReadonlySet<string> = new Set();

/**
 * Where each pilgrim is with the steps the agency follows. All steps side by
 * side, to see who is missing what; or one step, to type its numbers and dates
 * down the whole group. Those ticked change together, and the details of each
 * can be copied to the ONPO and Nusuk sites.
 */
export function FollowUp({ pkg, followed }: { pkg: UmrahPackageDetail; followed: readonly FollowUpStep[] }) {
  const t = useTranslations("umrah.followUp");
  const manifest = useTranslations("umrah.manifest");
  const labels = useTranslations("labels");
  const change = useChangeStep(pkg.id);
  // A single step has nothing to be compared with.
  const [chosen, setChosen] = useState<FollowUpStep | null>(followed.length === 1 ? followed[0] : null);
  const [state, setState] = useState<StepState | null>(null);
  const [query, setQuery] = useState("");
  const [ticked, setTicked] = useState(NOBODY);
  const [changing, setChanging] = useState(false);
  // The list as it was when opened: marking someone as sent must not lose the place in it.
  const [copying, setCopying] = useState<{ ids: readonly string[]; id: string } | null>(null);

  // The settings may have changed since it was chosen.
  const step = chosen && followed.includes(chosen) ? chosen : null;
  const save: SaveStep = (pilgrim, of, values) => change(of, [pilgrim.id], values);

  if (pkg.pilgrims.length === 0) return <p className="py-16 text-center text-muted-foreground">{manifest("empty")}</p>;

  const term = query.trim().toLowerCase();
  const shown = pkg.pilgrims.filter(
    (p) =>
      (!step || !state || stepOf(p, step).state === state) &&
      [p.name, p.nameLatin, p.passport, ...followed.map((of) => stepOf(p, of).number)].some((value) => value?.toLowerCase().includes(term)),
  );
  // Another list starts without ticks; a search keeps them, to tick people one name after the other.
  const show = (next: FollowUpStep | null, only: StepState | null) => {
    setChosen(next);
    setState(only);
    setTicked(NOBODY);
  };
  const chosenOnes = pkg.pilgrims.filter((p) => ticked.has(p.id));
  const hidden = chosenOnes.filter((p) => !shown.includes(p)).length;
  const list = {
    pkg,
    shown,
    save,
    ticks: { ids: ticked, onChange: setTicked },
    onCopy: ({ id }: { id: string }) => setCopying({ ids: shown.map((p) => p.id), id }),
  };

  return (
    <div>
      <div className="flex flex-col justify-between gap-3 p-4 md:flex-row md:items-center">
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("steps")}>
          {followed.length > 1 && (
            <Pill pressed={step === null} onClick={() => show(null, null)}>
              {t("all")}
            </Pill>
          )}
          {followed.map((of) => {
            const waiting = waitingFor(pkg.pilgrims, of);
            return (
              <Pill key={of} pressed={step === of} onClick={() => show(of, null)} className={waiting === 0 ? "text-green-700" : undefined}>
                {t(waiting === 0 ? "through" : "waiting", { step: labels(`followUpStep.${of}`), count: waiting })}
              </Pill>
            );
          })}
        </div>
        <div className="relative w-full md:w-72">
          <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("searchHint")}
            aria-label={manifest("search")}
            className="ps-9"
          />
        </div>
      </div>
      {step && (
        <div className="flex flex-wrap items-center gap-2 px-4 pb-4" role="group" aria-label={t("filter")}>
          {STEP_STATES.map((of) => {
            const count = pkg.pilgrims.filter((p) => stepOf(p, step).state === of).length;
            if (count === 0 && state !== of) return null;
            return (
              <button
                key={of}
                type="button"
                aria-pressed={state === of}
                onClick={() => show(step, state === of ? null : of)}
                className={cn("rounded-full border px-3 py-1 text-xs font-bold", STEP_STATE_STYLE[of], state === of && "ring-2 ring-ring")}
              >
                {t("count", { state: labels(`stepState.${of}`), count })}
              </button>
            );
          })}
        </div>
      )}
      {step === "visa" && <VisaHint pkg={pkg} />}
      {step ? <OneStep key={step} {...list} step={step} /> : <AllSteps {...list} followed={followed} />}
      {chosenOnes.length > 0 && (
        <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 border-t border-blue-100 bg-blue-50 px-4 py-3">
          <p role="status" className="text-sm font-bold text-blue-800">
            {t("bulk.chosen", { count: chosenOnes.length })}{" "}
            {hidden > 0 && <span className="font-normal">{t("bulk.hidden", { count: hidden })}</span>}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setChanging(true)}>{t("bulk.change")}</Button>
            <Button variant="outline" onClick={() => setTicked(NOBODY)}>
              {t("bulk.clear")}
            </Button>
          </div>
        </div>
      )}
      <ChangeStepDialog
        open={changing}
        pilgrims={chosenOnes}
        steps={step ? [step] : followed}
        onChange={async (...args) => (await change(...args)).ok}
        onTick={(pilgrims) => setTicked(new Set(pilgrims.map((p) => p.id)))}
        onClose={() => setChanging(false)}
      />
      <PilgrimDetailsDialog
        pkg={pkg}
        list={copying?.ids ?? []}
        id={copying?.id ?? null}
        step={step}
        save={save}
        onMove={(id) => setCopying((now) => now && { ...now, id })}
        onClose={() => setCopying(null)}
      />
    </div>
  );
}

function Pill({ pressed, onClick, className, children }: { pressed: boolean; onClick: () => void; className?: string; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "rounded-lg border px-3 py-1.5 text-sm",
        pressed ? "border-foreground bg-foreground font-bold text-background" : cn("bg-card", className),
      )}
    >
      {children}
    </button>
  );
}

function VisaHint({ pkg }: { pkg: UmrahPackageDetail }) {
  const t = useTranslations("umrah.followUp");
  const from = earliestVisa(pkg);
  return (
    <p className="px-4 pb-4 text-xs text-muted-foreground">
      {from
        ? t.rich("visaHintFrom", {
            from,
            d: (chunks) => (
              <bdi dir="ltr" className="whitespace-nowrap">
                {chunks}
              </bdi>
            ),
          })
        : t("visaHint")}
    </p>
  );
}
