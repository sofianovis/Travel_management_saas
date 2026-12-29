import { useState } from "react";
import { useTranslations } from "use-intl";
import type { ImportField } from "@/lib/import/fields";
import { findTitles, guessMapping, type Mapping, type Table } from "@/lib/import/columns";
import { readLines, withoutBadValues } from "@/lib/import/lines";
import { FileError, MAX_LINES, openList, type FileProblem, type Sheet } from "@/lib/import/open-files";
import type { DraftLine } from "@/lib/import/review";
import { useImportLines } from "./use-import-lines";

const NONE_REQUIRED: readonly ImportField[] = [];

/** The columns of a sheet: its widest line, looked for among the first ones. */
const widthOf = (table: Table) => Math.max(0, ...table.slice(0, 200).map((row) => row.length));

/** The field guessed for each column, with an entry for columns that have no title. */
function guess(table: Table, titles: number): Mapping {
  const guessed = titles < 0 ? [] : guessMapping(table[titles]);
  return Array.from({ length: widthOf(table) }, (_, column) => guessed[column] ?? null);
}

/** An Excel or CSV list: the file is opened, its columns recognised, then its lines checked and saved. */
export function useExcelList() {
  const labels = useTranslations("labels");
  const lines = useImportLines<DraftLine>("excel", NONE_REQUIRED);
  const { setLines } = lines;
  const [step, setStep] = useState<"file" | "columns" | "lines">("file");
  const [opening, setOpening] = useState(false);
  const [problem, setProblem] = useState<FileProblem | null>(null);
  const [fileName, setFileName] = useState("");
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [sheet, setSheet] = useState(0);
  const [titles, setTitles] = useState(-1);
  const [mapping, setMapping] = useState<Mapping>([]);

  const chooseTitles = (table: Table, line: number) => {
    setTitles(line);
    setMapping(guess(table, line));
  };
  const chooseSheet = (all: Sheet[], index: number) => {
    setSheet(index);
    chooseTitles(all[index].table, findTitles(all[index].table));
  };

  const open = async (file: File) => {
    setOpening(true);
    setProblem(null);
    try {
      const all = await openList(file);
      setFileName(file.name);
      setSheets(all);
      // The first sheet with titles we know; notes or totals may come before it.
      chooseSheet(
        all,
        Math.max(
          0,
          all.findIndex(({ table }) => findTitles(table) >= 0),
        ),
      );
      setLines([]);
      setStep("columns");
    } catch (error) {
      setProblem(error instanceof FileError ? error.problem : "notList");
    } finally {
      setOpening(false);
    }
  };

  const table = sheets[sheet]?.table ?? [];
  const toLines = () => {
    const read = readLines(table, titles, mapping, labels("nationality.algerian"));
    if (read.length === 0) return setProblem("emptyList");
    if (read.length > MAX_LINES) return setProblem("tooLong");
    setProblem(null);
    setLines(read);
    setStep("lines");
  };

  return {
    ...lines,
    step,
    opening,
    problem,
    fileName,
    sheets,
    sheet,
    chooseSheet: (index: number) => chooseSheet(sheets, index),
    table,
    titles,
    chooseTitles: (line: number) => chooseTitles(table, line),
    mapping,
    /** A field is filled by one column: giving it to another takes it from the first. */
    setField: (column: number, field: ImportField | null) =>
      setMapping((old) => old.map((current, i) => (i === column ? field : current === field ? null : current))),
    open,
    toLines,
    backToColumns: () => {
      setLines([]);
      setStep("columns");
    },
    clearBad: () => setLines((all) => all.map((line) => (line.saved || line.skipped ? line : withoutBadValues(line)))),
    reset: () => {
      setLines([]);
      setSheets([]);
      setProblem(null);
      setStep("file");
    },
  };
}

export type ExcelList = ReturnType<typeof useExcelList>;
