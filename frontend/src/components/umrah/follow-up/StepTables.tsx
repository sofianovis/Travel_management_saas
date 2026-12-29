"use client";

import type { ReactNode } from "react";
import { useTranslations } from "use-intl";
import { CardCell, CardRow, CardTable, CardTableBody, CardTableHeader, CardTableStatus } from "@/components/data/CardTable";
import { Day } from "@/components/data/Day";
import { Cell, type CellSaved } from "@/components/form/Cell";
import { Checkbox } from "@/components/ui/checkbox";
import { TableHead } from "@/components/ui/table";
import type { FollowUpStep, Pilgrim, StepState, UmrahPackageDetail } from "@/lib/api/types";
import { STEP_STATES } from "@/lib/api/values";
import { businessToday } from "@/lib/format";
import { useOptions } from "@/lib/i18n/use-options";
import { stepOf, visaEndsTooSoon } from "@/lib/umrah/steps";
import { cn } from "cn";
import { Choice } from "../PilgrimFields";
import { STEP_STATE_STYLE } from "../umrah-utils";
import type { StepChange } from "./use-change-step";

/** Changes one step of one pilgrim. */
export type SaveStep = (pilgrim: Pilgrim, step: FollowUpStep, change: StepChange) => Promise<CellSaved>;

/** The pilgrims ticked, to change their step together. */
export interface Ticks {
  ids: ReadonlySet<string>;
  onChange: (ids: ReadonlySet<string>) => void;
}

interface ListProps {
  pkg: UmrahPackageDetail;
  shown: readonly Pilgrim[];
  ticks: Ticks;
  save: SaveStep;
  /** Opens the window where a pilgrim's details are copied. */
  onCopy: (pilgrim: Pilgrim) => void;
}

/** The list itself: the ticks, the pilgrims, and the columns of the view. */
function PilgrimTable({
  shown,
  ticks,
  onCopy,
  headings,
  cells,
}: Pick<ListProps, "shown" | "ticks" | "onCopy"> & {
  headings: ReadonlyArray<{ key: string; label: string }>;
  cells: (pilgrim: Pilgrim) => ReactNode;
}) {
  const t = useTranslations("umrah.followUp");
  const manifest = useTranslations("umrah.manifest");
  const all = shown.length > 0 && shown.every((p) => ticks.ids.has(p.id));
  const some = shown.some((p) => ticks.ids.has(p.id));

  const toggle = (pilgrims: readonly Pilgrim[], on: boolean) => {
    const next = new Set(ticks.ids);
    for (const { id } of pilgrims)
      if (on) next.add(id);
      else next.delete(id);
    ticks.onChange(next);
  };

  // In the header row, or above the cards. Those a search hides keep their own tick.
  const tickShown = (
    <Checkbox
      checked={all ? true : some ? "indeterminate" : false}
      disabled={shown.length === 0}
      onCheckedChange={() => toggle(shown, !all)}
      aria-label={t("bulk.tickShown")}
    />
  );

  return (
    <CardTable
      toolbar={
        <label className="flex items-center gap-2 text-sm">
          {tickShown} {t("bulk.tickShown")}
        </label>
      }
    >
      <CardTableHeader>
        <TableHead className="w-10 ps-6">{tickShown}</TableHead>
        <TableHead>{manifest("pilgrim")}</TableHead>
        {headings.map(({ key, label }) => (
          <TableHead key={key}>{label}</TableHead>
        ))}
      </CardTableHeader>
      <CardTableBody>
        {shown.length === 0 && <CardTableStatus loading={false} columns={headings.length + 2} empty={manifest("noMatch")} />}
        {shown.map((p) => {
          const on = ticks.ids.has(p.id);
          return (
            <CardRow key={p.id} data-state={on ? "selected" : undefined}>
              <CardCell layout="corner" className="ps-6">
                <Checkbox checked={on} onCheckedChange={() => toggle([p], !on)} aria-label={t("bulk.tick", { name: p.name })} />
              </CardCell>
              <CardCell layout="title">
                <p className="font-bold text-gray-900">{p.name}</p>
                <p dir="ltr" className="text-page-start font-mono text-sm text-gray-500">
                  {p.passport ?? "—"}
                </p>
                <button
                  type="button"
                  onClick={() => onCopy(p)}
                  aria-haspopup="dialog"
                  aria-label={t("details.openOf", { name: p.name })}
                  // Taller on a phone, for a finger.
                  className="block cursor-pointer rounded-sm py-2.5 text-start text-xs text-gray-600 underline decoration-dotted underline-offset-4 hover:decoration-solid md:py-0.5"
                >
                  {t("details.open")}
                </button>
              </CardCell>
              {cells(p)}
            </CardRow>
          );
        })}
      </CardTableBody>
    </CardTable>
  );
}

export function StateChoice({ pilgrim, step, save }: { pilgrim: Pilgrim; step: FollowUpStep; save: SaveStep }) {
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

/** The number of a step, saved when left. `named`: outside a column that says what it is. */
export function NumberField({
  pilgrim,
  step,
  save,
  named = false,
  className,
}: {
  pilgrim: Pilgrim;
  step: FollowUpStep;
  save: SaveStep;
  named?: boolean;
  className?: string;
}) {
  const t = useTranslations("umrah.followUp");
  const field = t(`numbers.${step}`);
  return (
    <Cell
      label={t("fieldOf", { field, name: pilgrim.name })}
      placeholder={named ? field : undefined}
      value={stepOf(pilgrim, step).number}
      maxLength={50}
      onSave={(value) => save(pilgrim, step, { number: value || null })}
      className={className}
    />
  );
}

/** All steps side by side, to see who is missing what. */
export function AllSteps({ pkg, followed, save, ...list }: ListProps & { followed: readonly FollowUpStep[] }) {
  const labels = useTranslations("labels");
  const headings = followed.map((step) => ({ key: step, label: labels(`followUpStep.${step}`) }));
  return (
    <PilgrimTable
      {...list}
      headings={headings}
      cells={(p) =>
        followed.map((step) => {
          const { number, date } = stepOf(p, step);
          return (
            <CardCell key={step} label={labels(`followUpStep.${step}`)}>
              <div className="inline-flex flex-col items-start as-cards:items-end">
                <StateChoice pilgrim={p} step={step} save={save} />
                {number && (
                  <p dir="ltr" className="mt-1 max-w-40 truncate font-mono text-sm text-gray-700" title={number}>
                    {number}
                  </p>
                )}
                {date && (
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    <Day date={date} />
                  </p>
                )}
                {step === "visa" && <VisaWarning pilgrim={p} pkg={pkg} />}
              </div>
            </CardCell>
          );
        })
      }
    />
  );
}

/** One step, to type its numbers and dates down the whole group. */
export function OneStep({ pkg, step, save, ...list }: ListProps & { step: FollowUpStep }) {
  const t = useTranslations("umrah.followUp");
  const fields = useTranslations("common.fields");
  const today = businessToday();
  const numberLabel = t(`numbers.${step}`);
  const dateLabel = t("date");
  return (
    <PilgrimTable
      {...list}
      headings={[
        { key: "state", label: t("state") },
        { key: "number", label: numberLabel },
        { key: "date", label: dateLabel },
        { key: "by", label: t("by") },
      ]}
      cells={(p) => {
        const { state, date, by } = stepOf(p, step);
        return (
          <>
            <CardCell label={t("state")}>
              <StateChoice pilgrim={p} step={step} save={save} />
            </CardCell>
            <CardCell label={numberLabel}>
              <NumberField pilgrim={p} step={step} save={save} className="w-40" />
            </CardCell>
            <CardCell label={dateLabel}>
              <Cell
                kind="date"
                max={today}
                label={t("fieldOf", { field: dateLabel, name: p.name })}
                value={date}
                // A step to do has no date yet; the day it moves is written by itself.
                disabled={state === "todo"}
                check={(value) => (value === "" ? fields("dateNeeded") : value > today ? t("future") : undefined)}
                onSave={(value) => save(p, step, { date: value })}
                className="w-36"
              />
              {step === "visa" && <VisaWarning pilgrim={p} pkg={pkg} />}
            </CardCell>
            <CardCell label={t("by")} className="text-xs text-muted-foreground">
              {by ?? "—"}
            </CardCell>
          </>
        );
      }}
    />
  );
}
