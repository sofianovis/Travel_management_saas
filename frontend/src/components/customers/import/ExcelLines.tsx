"use client";

import { useState } from "react";
import { useTranslations } from "use-intl";
import { ChoiceButtons } from "@/components/data/ChoiceButtons";
import { Pagination } from "@/components/data/Pagination";
import { Section } from "@/components/data/Section";
import { Button } from "@/components/ui/button";
import { dayFirst, isolated } from "@/lib/format";
import { IMPORT_FIELDS, type ImportField } from "@/lib/import/fields";
import { hasName, namesOf } from "@/lib/import/lines";
import { inGroup, type DraftLine, type LineGroup, type ReviewedLine } from "@/lib/import/review";
import { LineField, useFieldLabel } from "./LineField";
import { LineNotices } from "./LineNotices";
import { StatusBadge } from "./StatusBadge";
import type { ExcelList } from "./use-excel-list";

type Group = LineGroup | "all";
const PAGE_SIZE = 20;

/** Third step of an Excel import: the people of the file, those that need someone first. */
export function ExcelLines({
  list,
  onChangeColumns,
  onOpenCustomer,
}: {
  list: ExcelList;
  onChangeColumns: () => void;
  onOpenCustomer: (id: string) => void;
}) {
  const t = useTranslations("imports.excel");
  const { reviewed, counts, mapping } = list;
  const [group, setGroup] = useState<Group>(() => (counts.todo > 0 ? "todo" : "all"));
  const [page, setPage] = useState(1);
  /** Lines worked on since the filter was chosen: they stay where they are, even once corrected. */
  const [touched, setTouched] = useState<ReadonlySet<number>>(new Set());

  const shown = group === "all" ? reviewed : reviewed.filter(({ line, status }) => inGroup(group, status) || touched.has(line.id));
  const lastPage = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const at = Math.min(page, lastPage);
  const bad = list.lines.filter(
    (line) => !line.saved && !line.skipped && Object.values(line.problems).some(({ kind }) => kind !== "zerosLost"),
  ).length;
  const groups = (["all", "todo", "ready", "out", "saved"] as const).filter((name) => name !== "saved" || counts.saved > 0);

  const choose = (next: Group) => {
    setGroup(next);
    setPage(1);
    setTouched(new Set());
  };

  return (
    <Section
      title={t("linesTitle")}
      description={t("linesHint", { name: isolated(list.fileName) })}
      action={
        <Button type="button" variant="outline" disabled={list.saving !== null} onClick={onChangeColumns}>
          {t("changeColumns")}
        </Button>
      }
    >
      <div className="space-y-3 border-b border-gray-100 p-5">
        <ChoiceButtons
          label={t("filter")}
          value={group}
          onChange={choose}
          options={groups.map((name) => ({ value: name, label: t(`groups.${name}`, { count: name === "all" ? reviewed.length : counts[name] }) }))}
        />
        {bad > 0 && (
          <div className="flex flex-col items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
            <p>{t("bad", { count: bad })}</p>
            <Button type="button" variant="outline" size="sm" className="bg-white" onClick={list.clearBad}>
              {t("clearBad")}
            </Button>
          </div>
        )}
      </div>

      {shown.length === 0 ? (
        <p className="p-8 text-center text-sm text-muted-foreground">{t("noLine")}</p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {shown.slice((at - 1) * PAGE_SIZE, at * PAGE_SIZE).map((entry) => (
            <Line
              key={entry.line.id}
              reviewed={entry}
              columns={mapping.filter((field) => field !== null)}
              locked={list.saving !== null}
              onOpenCustomer={onOpenCustomer}
              change={(edit) => {
                setTouched((ids) => (ids.has(entry.line.id) ? ids : new Set([...ids, entry.line.id])));
                list.change(entry.line.id, edit);
              }}
            />
          ))}
        </ul>
      )}
      <Pagination page={at} pageSize={PAGE_SIZE} total={shown.length} onPageChange={setPage} />
    </Section>
  );
}

/** One person: who, where the line stands, and the values to correct. "Edit" shows every column. */
function Line({
  reviewed,
  columns,
  locked,
  change,
  onOpenCustomer,
}: {
  reviewed: ReviewedLine;
  columns: ImportField[];
  locked: boolean;
  change: (edit: (line: DraftLine) => DraftLine) => void;
  onOpenCustomer: (id: string) => void;
}) {
  const t = useTranslations("imports");
  const fieldLabel = useFieldLabel();
  const [open, setOpen] = useState(false);
  const { line, status } = reviewed;
  const { arabic, latin } = namesOf(line.values);
  const name = t("excel.line", { number: line.id });
  const closed = status === "saved" || status === "skipped";
  const fields = closed
    ? []
    : IMPORT_FIELDS.filter((field) => (open ? columns.includes(field) || line.values[field] !== "" : line.flagged?.includes(field)));
  const facts = (["passport", "dateOfBirth", "phone"] as const).filter((field) => line.values[field] !== "" && !line.problems[field]);

  return (
    <li className="space-y-3 px-5 py-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-xs text-muted-foreground">{name}</span>
            <span className="font-bold break-words text-gray-900">
              <bdi>{arabic || latin || t("passports.noName")}</bdi>
              {arabic && latin && (
                <span className="font-normal text-gray-600">
                  {" · "}
                  <bdi>{latin}</bdi>
                </span>
              )}
            </span>
            <StatusBadge status={status} />
          </p>
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-600">
            {facts.map((field) => (
              <span key={field}>
                {t.rich("excel.fact", {
                  field: fieldLabel(field),
                  value: field === "dateOfBirth" ? dayFirst(line.values[field]) : line.values[field],
                  v: (chunks) => (
                    <bdi dir="ltr" className="font-medium text-gray-900">
                      {chunks}
                    </bdi>
                  ),
                })}
              </span>
            ))}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {line.saved && (
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenCustomer(line.saved!.id)}>
              {t("openCustomer")}
            </Button>
          )}
          {!closed && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-expanded={open}
              aria-label={t(open ? "closeLine" : "editLine", { line: name })}
              onClick={() => setOpen(!open)}
            >
              {t(open ? "close" : "edit")}
            </Button>
          )}
          {status === "skipped" && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={locked}
              aria-label={t("restoreLine", { line: name })}
              onClick={() => change((old) => ({ ...old, skipped: false }))}
            >
              {t("restore")}
            </Button>
          )}
          {!closed && status !== "known" && status !== "repeated" && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={locked}
              aria-label={t("leaveOutLine", { line: name })}
              onClick={() => change((old) => ({ ...old, skipped: true }))}
            >
              {t("leaveOut")}
            </Button>
          )}
        </div>
      </div>
      <LineNotices reviewed={reviewed} lineName={(id) => t("excel.line", { number: id })} change={change} actions={{ onOpen: onOpenCustomer }} />
      {fields.length > 0 && (
        <fieldset disabled={locked} className="grid min-w-0 gap-4 rounded-lg bg-muted/40 p-4 sm:grid-cols-2 lg:grid-cols-3">
          {fields.map((field) => (
            <LineField
              key={field}
              line={line}
              field={field}
              change={change}
              missing={(field === "name" || field === "nameLatin") && !hasName(line.values) ? t("nameRequired") : undefined}
            />
          ))}
        </fieldset>
      )}
    </li>
  );
}
