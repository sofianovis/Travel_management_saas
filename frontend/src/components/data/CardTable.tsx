import type { ComponentProps, ReactNode } from "react";
import { ArrowDownUp } from "lucide-react";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "cn";
import { FilterSelect } from "./FilterSelect";
import { ReadFailed } from "./ReadFailed";

/*
 * A table that turns into cards where it has no room for its columns: each
 * row becomes a card, and each cell a "label: value" line.
 *
 * It follows the width of its own container (a CSS container query, under
 * 48rem), not of the screen, so it also works beside the sidebar on tablets
 * and inside dialogs. The markup is written once: nothing is duplicated for
 * screen readers.
 */

/** `toolbar` is shown only with cards, which have no header row: put sorting and "select all" there. */
export function CardTable({ toolbar, className, children }: { toolbar?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <div className={cn("@container/table", className)}>
      {toolbar && <div className="flex flex-wrap items-center gap-3 border-b border-gray-100 p-3 @3xl/table:hidden">{toolbar}</div>}
      <Table className="@max-3xl/table:block">{children}</Table>
    </div>
  );
}

export function CardTableHeader({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <TableHeader className="@max-3xl/table:hidden">
      <TableRow className={cn("text-xs text-muted-foreground", className)}>{children}</TableRow>
    </TableHeader>
  );
}

/** Cards stand side by side once two fit. */
export function CardTableBody(props: ComponentProps<typeof TableBody>) {
  return (
    <TableBody
      {...props}
      className="@max-3xl/table:grid @max-3xl/table:grid-cols-1 @max-3xl/table:items-start @max-3xl/table:gap-3 @max-3xl/table:p-3 @xl/table:grid-cols-2"
    />
  );
}

export function CardRow({ className, ...props }: ComponentProps<typeof TableRow>) {
  return (
    <TableRow
      {...props}
      className={cn("@max-3xl/table:relative @max-3xl/table:block @max-3xl/table:rounded-xl @max-3xl/table:border! @max-3xl/table:p-3", className)}
    />
  );
}

const CELL_LAYOUT = {
  /** What the row is about: heads the card, without a label. */
  title: "@max-3xl/table:block @max-3xl/table:pb-2 @max-3xl/table:pe-8",
  field: "@max-3xl/table:flex @max-3xl/table:items-start @max-3xl/table:justify-between @max-3xl/table:gap-4 @max-3xl/table:py-1.5",
  /** Buttons: a line of their own at the bottom, large enough for a finger. */
  actions:
    "@max-3xl/table:mt-2 @max-3xl/table:block @max-3xl/table:border-t @max-3xl/table:pt-3 @max-3xl/table:[&_[data-size=icon-sm]]:size-10 @max-3xl/table:[&_[data-size=icon]]:size-10 @max-3xl/table:[&_[data-size=sm]]:h-10",
  /** The row's checkbox: in the card's corner. */
  corner: "@max-3xl/table:absolute @max-3xl/table:end-3 @max-3xl/table:top-3",
} as const;

type CardCellProps = Omit<ComponentProps<typeof TableCell>, "title"> &
  ({ label: string; layout?: "field" } | { label?: undefined; layout: Exclude<keyof typeof CELL_LAYOUT, "field"> });

/** `label` is the column's name, shown beside the value on cards. */
export function CardCell({ label, layout = "field", className, children, ...props }: CardCellProps) {
  return (
    <TableCell
      {...props}
      className={cn("@max-3xl/table:max-w-none @max-3xl/table:p-0 @max-3xl/table:whitespace-normal", CELL_LAYOUT[layout], className)}
    >
      {label ? (
        <>
          <span className="shrink-0 text-xs text-muted-foreground @3xl/table:hidden">{label}</span>
          <div className="min-w-0 @max-3xl/table:text-end @max-3xl/table:[&_[dir=ltr]]:text-page-end">{children}</div>
        </>
      ) : (
        children
      )}
    </TableCell>
  );
}

/** The body of a table without rows: placeholders while loading, else the `empty` message; `failed`: it could not be read. */
export function CardTableStatus({
  loading,
  failed = false,
  empty,
  columns,
  rows = 5,
}: {
  loading: boolean;
  failed?: boolean;
  empty: ReactNode;
  columns: number;
  rows?: number;
}) {
  const full = "@max-3xl/table:col-span-full @max-3xl/table:block";
  if (!loading) {
    return (
      <TableRow className={full}>
        <TableCell colSpan={columns} className={cn("py-12 text-center whitespace-normal text-muted-foreground", full)}>
          {failed ? <ReadFailed className="py-0" /> : empty}
        </TableCell>
      </TableRow>
    );
  }
  return Array.from({ length: rows }, (_, i) => (
    <TableRow key={i} className={full}>
      <TableCell colSpan={columns} className={cn("px-6", full)}>
        <Skeleton className="h-10 w-full" />
      </TableCell>
    </TableRow>
  ));
}

/** Sorting for cards, in place of the column headers (SortHead). Choosing the same column again turns the order around. */
export function CardSort<T extends string>({
  columns,
  sort,
  onSort,
}: {
  columns: ReadonlyArray<{ value: T; label: string }>;
  sort: { sort: T; direction: "asc" | "desc" };
  onSort: (sort: T) => void;
}) {
  const t = useTranslations("common.sort");
  // A column without a header of its own (e.g. "newest first") is kept as a choice while it is the current one.
  const options = columns.some((c) => c.value === sort.sort) ? columns : [{ value: sort.sort, label: t("default") }, ...columns];
  return (
    <div className="flex items-center gap-2">
      <FilterSelect label={t("label")} value={sort.sort} options={options} onChange={(value) => value !== sort.sort && onSort(value as T)} />
      <Button type="button" variant="outline" onClick={() => onSort(sort.sort)}>
        <ArrowDownUp aria-hidden /> {sort.direction === "asc" ? t("ascending") : t("descending")}
      </Button>
    </div>
  );
}
