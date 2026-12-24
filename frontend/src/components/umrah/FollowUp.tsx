"use client";

import { useState, type ReactNode } from "react";
import { Search } from "lucide-react";
import { useTranslations } from "use-intl";
import { CardCell, CardRow, CardTable, CardTableBody, CardTableHeader, CardTableStatus } from "@/components/data/CardTable";
import { Input } from "@/components/ui/input";
import { TableHead } from "@/components/ui/table";
import type { FollowUpStep, Pilgrim, StepState, UmrahPackageDetail } from "@/lib/api/types";
import { STEP_STATES } from "@/lib/api/values";
import { businessToday } from "@/lib/format";
import { useOptions } from "@/lib/i18n/use-options";
import { earliestVisa, stepOf, visaEndsTooSoon, waitingFor } from "@/lib/umrah/steps";
import { cn } from "cn";
import { Cell, Choice } from "./PilgrimFields";
import { STEP_STATE_STYLE } from "./umrah-utils";
import { useChangeStep, type StepChange } from "./use-change-step";

type Save = (pilgrim: Pilgrim, step: FollowUpStep, change: StepChange) => Promise<boolean>;

/**
 * Where each pilgrim is with the steps the agency follows. All steps side by
 * side, to see who is missing what; or one step, to type its numbers and dates
 * down the whole group.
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

  // The settings may have changed since it was chosen.
  const step = chosen && followed.includes(chosen) ? chosen : null;
  const save: Save = (pilgrim, of, values) => change(of, [pilgrim.id], values);

  if (pkg.pilgrims.length === 0) return <p className="py-16 text-center text-muted-foreground">{manifest("empty")}</p>;

  const term = query.trim().toLowerCase();
  const shown = pkg.pilgrims.filter(
    (p) =>
      (!step || !state || stepOf(p, step).state === state) &&
      [p.name, p.nameLatin, p.passport, ...followed.map((of) => stepOf(p, of).number)].some((value) => value?.toLowerCase().includes(term)),
  );
  const choose = (next: FollowUpStep | null) => {
    setChosen(next);
    setState(null);
  };

  return (
    <div>
      <div className="flex flex-col justify-between gap-3 p-4 md:flex-row md:items-center">
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("steps")}>
          {followed.length > 1 && (
            <Pill pressed={step === null} onClick={() => choose(null)}>
              {t("all")}
            </Pill>
          )}
          {followed.map((of) => {
            const waiting = waitingFor(pkg.pilgrims, of);
            return (
              <Pill key={of} pressed={step === of} onClick={() => choose(of)} className={waiting === 0 ? "text-green-700" : undefined}>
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
                onClick={() => setState(state === of ? null : of)}
                className={cn("rounded-full border px-3 py-1 text-xs font-bold", STEP_STATE_STYLE[of], state === of && "ring-2 ring-ring")}
              >
                {t("count", { state: labels(`stepState.${of}`), count })}
              </button>
            );
          })}
        </div>
      )}
      {step === "visa" && <VisaHint pkg={pkg} />}
      {step ? <OneStep pkg={pkg} step={step} shown={shown} save={save} /> : <AllSteps pkg={pkg} followed={followed} shown={shown} save={save} />}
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

function PilgrimCell({ pilgrim }: { pilgrim: Pilgrim }) {
  return (
    <CardCell layout="title" className="ps-6">
      <p className="font-bold text-gray-900">{pilgrim.name}</p>
      <p dir="ltr" className="text-page-start font-mono text-xs text-gray-500">
        {pilgrim.passport ?? "—"}
      </p>
    </CardCell>
  );
}

function StateChoice({ pilgrim, step, save }: { pilgrim: Pilgrim; step: FollowUpStep; save: Save }) {
  const t = useTranslations("umrah.followUp");
  const labels = useTranslations("labels");
  const options = useOptions();
  const { state } = stepOf(pilgrim, step);
  return (
    <Choice
      label={t("stateOf", { step: labels(`followUpStep.${step}`), name: pilgrim.name })}
      value={state}
      options={options("stepState", STEP_STATES)}
      onChange={(value) => void save(pilgrim, step, { state: value as StepState })}
      className={cn("w-28 rounded-full text-xs font-bold", STEP_STATE_STYLE[state])}
    />
  );
}

/** A visa that ends before the group lands. */
function VisaWarning({ pilgrim, pkg }: { pilgrim: Pilgrim; pkg: UmrahPackageDetail }) {
  const t = useTranslations("umrah.followUp");
  if (pkg.status === "completed" || !visaEndsTooSoon(pilgrim, pkg)) return null;
  return <p className="mt-1 max-w-40 text-xs font-bold text-balance whitespace-normal text-orange-700">{t("visaTooEarly")}</p>;
}

type ListProps = { pkg: UmrahPackageDetail; shown: readonly Pilgrim[]; save: Save };

function AllSteps({ pkg, followed, shown, save }: ListProps & { followed: readonly FollowUpStep[] }) {
  const manifest = useTranslations("umrah.manifest");
  const labels = useTranslations("labels");
  return (
    <CardTable>
      <CardTableHeader>
        <TableHead className="ps-6">{manifest("pilgrim")}</TableHead>
        {followed.map((step) => (
          <TableHead key={step}>{labels(`followUpStep.${step}`)}</TableHead>
        ))}
      </CardTableHeader>
      <CardTableBody>
        {shown.length === 0 && <CardTableStatus loading={false} columns={followed.length + 1} empty={manifest("noMatch")} />}
        {shown.map((p) => (
          <CardRow key={p.id}>
            <PilgrimCell pilgrim={p} />
            {followed.map((step) => {
              const { number, date } = stepOf(p, step);
              return (
                <CardCell key={step} label={labels(`followUpStep.${step}`)}>
                  <div className="inline-flex flex-col items-start @max-3xl/table:items-end">
                    <StateChoice pilgrim={p} step={step} save={save} />
                    {number && (
                      <p dir="ltr" className="mt-1 max-w-40 truncate font-mono text-xs text-gray-700" title={number}>
                        {number}
                      </p>
                    )}
                    {date && (
                      <p dir="ltr" className="mt-0.5 text-xs text-muted-foreground">
                        {date}
                      </p>
                    )}
                    {step === "visa" && <VisaWarning pilgrim={p} pkg={pkg} />}
                  </div>
                </CardCell>
              );
            })}
          </CardRow>
        ))}
      </CardTableBody>
    </CardTable>
  );
}

function OneStep({ pkg, step, shown, save }: ListProps & { step: FollowUpStep }) {
  const t = useTranslations("umrah.followUp");
  const manifest = useTranslations("umrah.manifest");
  const today = businessToday();
  const numberLabel = t(`numbers.${step}`);
  const dateLabel = t("date");
  return (
    <CardTable>
      <CardTableHeader>
        <TableHead className="ps-6">{manifest("pilgrim")}</TableHead>
        <TableHead>{t("state")}</TableHead>
        <TableHead>{numberLabel}</TableHead>
        <TableHead>{dateLabel}</TableHead>
        <TableHead>{t("by")}</TableHead>
      </CardTableHeader>
      <CardTableBody>
        {shown.length === 0 && <CardTableStatus loading={false} columns={5} empty={manifest("noMatch")} />}
        {shown.map((p) => {
          const { state, number, date, by } = stepOf(p, step);
          return (
            <CardRow key={p.id}>
              <PilgrimCell pilgrim={p} />
              <CardCell label={t("state")}>
                <StateChoice pilgrim={p} step={step} save={save} />
              </CardCell>
              <CardCell label={numberLabel}>
                <Cell
                  label={t("fieldOf", { field: numberLabel, name: p.name })}
                  value={number}
                  maxLength={50}
                  onSave={(value) => save(p, step, { number: value || null })}
                  className="w-40"
                />
              </CardCell>
              <CardCell label={dateLabel}>
                <Cell
                  type="date"
                  max={today}
                  label={t("fieldOf", { field: dateLabel, name: p.name })}
                  value={date}
                  // A step to do has no date yet; the day it moves is written by itself.
                  disabled={state === "todo"}
                  check={(value) => (value > today ? t("future") : undefined)}
                  onSave={(value) => (value ? save(p, step, { date: value }) : Promise.resolve(false))}
                  className="w-36"
                />
                {step === "visa" && <VisaWarning pilgrim={p} pkg={pkg} />}
              </CardCell>
              <CardCell label={t("by")} className="text-xs text-muted-foreground">
                {by ?? "—"}
              </CardCell>
            </CardRow>
          );
        })}
      </CardTableBody>
    </CardTable>
  );
}
