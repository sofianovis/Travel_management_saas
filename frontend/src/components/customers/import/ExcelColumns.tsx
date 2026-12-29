"use client";

import { useId } from "react";
import { ArrowLeft } from "lucide-react";
import { useTranslations } from "use-intl";
import { Section } from "@/components/data/Section";
import { FormAlert } from "@/components/form/FormAlert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { plainText, type Cell } from "@/lib/import/cells";
import { isolated } from "@/lib/format";
import { IMPORT_FIELDS, type ImportField } from "@/lib/import/fields";
import { useFieldLabel } from "./LineField";
import type { ExcelList } from "./use-excel-list";

const UNUSED = "unused";
const SAMPLES = 3;
const TITLE_LINES = 15;

/** 0 -> A, 26 -> AA, as Excel names them. */
const letterOf = (column: number): string => (column < 26 ? "" : letterOf(Math.floor(column / 26) - 1)) + String.fromCharCode(65 + (column % 26));

const showCell = (cell: Cell) => {
  const text = cell instanceof Date ? cell.toISOString().slice(0, 10).split("-").reverse().join("/") : plainText(String(cell ?? ""));
  return text.length > 40 ? `${text.slice(0, 40)}…` : text;
};

const NAMES: readonly ImportField[] = ["name", "nameLatin", "firstName", "lastName", "firstNameLatin", "lastNameLatin"];

/** Second step of an Excel import: which field each column fills. Guessed from the titles; staff correct it. */
export function ExcelColumns({ list, onRestart, onCheck }: { list: ExcelList; onRestart: () => void; onCheck: () => void }) {
  const t = useTranslations("imports.excel");
  const all = useTranslations("imports");
  const fieldLabel = useFieldLabel();
  const id = useId();
  const { table, titles, mapping, sheets } = list;
  const hasNames = NAMES.some((field) => mapping.includes(field));

  return (
    <Section
      title={t("columnsTitle")}
      description={t("columnsHint")}
      action={
        <Button type="button" variant="outline" onClick={onRestart}>
          {all("again")}
        </Button>
      }
    >
      <div className="grid gap-4 border-b border-gray-100 p-5 sm:grid-cols-2 lg:max-w-2xl">
        {sheets.length > 1 && (
          <div className="space-y-2">
            <Label htmlFor={`${id}-sheet`}>{t("sheet")}</Label>
            <Select value={String(list.sheet)} onValueChange={(value) => list.chooseSheet(Number(value))}>
              <SelectTrigger id={`${id}-sheet`} className="w-full bg-card data-[size=default]:h-10">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {sheets.map(({ name }, i) => (
                  <SelectItem key={i} value={String(i)}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <div className="space-y-2">
          <Label htmlFor={`${id}-titles`}>{t("titlesLine")}</Label>
          <Select value={String(titles)} onValueChange={(value) => list.chooseTitles(Number(value))}>
            <SelectTrigger id={`${id}-titles`} className="w-full bg-card data-[size=default]:h-10">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="-1">{t("noTitles")}</SelectItem>
              {table.slice(0, TITLE_LINES).map((_, i) => (
                <SelectItem key={i} value={String(i)}>
                  {t("titlesAt", { line: i + 1 })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <ul className="divide-y divide-gray-100">
        {mapping.map((field, column) => {
          const title = titles < 0 ? "" : showCell(table[titles]?.[column]);
          const values = new Set<string>();
          for (const row of table.slice(titles + 1)) {
            const text = showCell(row[column]);
            if (text) values.add(text);
            if (values.size === SAMPLES) break;
          }
          if (title === "" && values.size === 0) return null;
          const name = title || t("column", { letter: letterOf(column) });
          return (
            <li key={column} className="grid items-center gap-3 px-5 py-3 sm:grid-cols-[1fr_18rem]">
              <div className="min-w-0">
                <p className="font-bold break-words text-gray-900">
                  <bdi>{name}</bdi>
                </p>
                <p className="text-sm break-words text-muted-foreground">
                  {values.size === 0 ? t("emptyColumn") : t("sample", { values: [...values].map(isolated).join(" · ") })}
                </p>
              </div>
              <Select value={field ?? UNUSED} onValueChange={(value) => list.setField(column, value === UNUSED ? null : (value as ImportField))}>
                <SelectTrigger aria-label={t("goesTo", { name: isolated(name) })} className="w-full bg-card data-[size=default]:h-10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={UNUSED}>{t("unused")}</SelectItem>
                  {IMPORT_FIELDS.map((option) => (
                    <SelectItem key={option} value={option}>
                      {fieldLabel(option)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </li>
          );
        })}
      </ul>

      <div className="space-y-3 border-t border-gray-100 p-5">
        <FormAlert message={!hasNames ? t("needName") : list.problem ? all(`fileErrors.${list.problem}`) : undefined} />
        <Button type="button" size="lg" disabled={!hasNames} onClick={onCheck}>
          {t("check")} <ArrowLeft aria-hidden className="ltr:rotate-180" />
        </Button>
      </div>
    </Section>
  );
}
