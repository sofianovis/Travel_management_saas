import { api } from "./api/client";
import type { Page } from "./api/types";
import type { EXPORTED_LISTS } from "./api/values";
import { businessToday } from "./format";

/** A CSV column: its header and how to read its value from a row. */
export type CsvColumn<T> = [header: string, read: (row: T) => string | number | null];

const cell = (value: string | number | null) => `"${String(value ?? "").replace(/"/g, '""')}"`;

export type ExportedList = (typeof EXPORTED_LISTS)[number];

/**
 * Asks the API before a list leaves as a file: it refuses without the
 * 'list.export' right and writes the export in the activity log. Call it
 * once the rows are known, before downloadCsv; a refusal throws.
 */
export function recordExport(list: ExportedList, rows: number, subject?: string) {
  return api.post<void>("/activity/exports", { list, rows, subject });
}

/** Downloads rows as CSV (opens in Excel; the BOM keeps Arabic and accents readable). */
export function downloadCsv<T>(rows: readonly T[], columns: CsvColumn<T>[], fileName: string) {
  const lines = [columns.map(([header]) => cell(header)).join(","), ...rows.map((row) => columns.map(([, read]) => cell(read(row))).join(","))];
  const url = URL.createObjectURL(new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${fileName}_${businessToday()}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * Downloads every row of a paged list as CSV, with the filters on screen.
 * Fetches 100 rows at a time, records the export, then saves the file.
 * Returns the number of rows. `fileName` is also the list's name for the log.
 */
export async function exportPagedCsv<T>(
  path: string,
  query: Record<string, string>,
  columns: CsvColumn<T>[],
  fileName: ExportedList,
): Promise<number> {
  const rows: T[] = [];
  for (let page = 1; ; page++) {
    const result = await api.get<Page<T>>(path, { query: { ...query, page, pageSize: 100 } });
    rows.push(...result.items);
    if (rows.length >= result.total || result.items.length === 0) break;
  }
  await recordExport(fileName, rows.length);
  downloadCsv(rows, columns, fileName);
  return rows.length;
}
