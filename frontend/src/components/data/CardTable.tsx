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
 * It follows the width of its own container, not of the screen, so it also
 * works beside the sidebar on tablets and inside dialogs: the variants
 * "as-cards:" and "as-table:" (globals.css). The markup is written once:
 * nothing is duplicated for screen readers.
 *
 * Should a table still be wider than its container, it scrolls sideways and
 * the buttons at the end of the rows stay in view.
 */

/**
 * `toolbar` is shown only with cards, which have no header row: put sorting and "select all" there.
 * `wide`: a table with many columns, shown as cards until there are 60rem for it instead of 48;
 * `small`: one with few, which only needs 32.
 */
export function CardTable({
  toolbar,
  wide = false,
  small = false,
  className,
  children,
}: {
  toolbar?: ReactNode;
  wide?: boolean;
  small?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn(wide ? "@container/wide-table" : small ? "@container/small-table" : "@container/table", className)}>
      {toolbar && <div className="flex flex-wrap items-center gap-3 border-b border-gray-100 p-3 as-table:hidden">{toolbar}</div>}
      {/* The title above the row buttons stays with them. */}
      <Table className="as-cards:block as-table:[&:has([data-cell=actions])_th:last-child]:sticky as-table:[&:has([data-cell=actions])_th:last-child]:end-0 as-table:[&:has([data-cell=actions])_th:last-child]:bg-card">
        {children}
      </Table>
    </div>
  );
}

export function CardTableHeader({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <TableHeader className="as-cards:hidden">
      <TableRow className={cn("text-xs text-muted-foreground", className)}>{children}</TableRow>
    </TableHeader>
  );
}

/** Cards stand side by side once two fit. */
export function CardTableBody(props: ComponentProps<typeof TableBody>) {
  return <TableBody {...props} className="grid-cols-1 as-cards:grid as-cards:items-start as-cards:gap-3 as-cards:p-3 @xl:grid-cols-2" />;
}

export function CardRow({ className, ...props }: ComponentProps<typeof TableRow>) {
  return (
    <TableRow
      {...props}
      className={cn(
        "bg-card hover:bg-muted has-aria-expanded:bg-muted as-cards:relative as-cards:block as-cards:rounded-xl as-cards:border! as-cards:p-3",
        className,
      )}
    />
  );
}

const CELL_LAYOUT = {
  /** What the row is about: heads the card, without a label. */
  title: "as-cards:block as-cards:pb-2 as-cards:pe-8",
  field: "as-cards:flex as-cards:items-start as-cards:justify-between as-cards:gap-4 as-cards:py-1.5",
  /** Buttons: a line of their own at the bottom, large enough for a finger; in a table, always in view. */
  actions:
    "as-table:sticky as-table:end-0 as-table:bg-inherit as-cards:mt-2 as-cards:block as-cards:border-t as-cards:pt-3 as-cards:[&_[data-size=icon-sm]]:size-10 as-cards:[&_[data-size=icon]]:size-10 as-cards:[&_[data-size=sm]]:h-10",
  /** The row's checkbox: in the card's corner. */
  corner: "as-cards:absolute as-cards:end-3 as-cards:top-3",
} as const;

type CardCellProps = Omit<ComponentProps<typeof TableCell>, "title"> &
  ({ label: string; layout?: "field" } | { label?: undefined; layout: Exclude<keyof typeof CELL_LAYOUT, "field"> });

/** `label` is the column's name, shown beside the value on cards. */
export function CardCell({ label, layout = "field", className, children, ...props }: CardCellProps) {
  return (
    <TableCell
      {...props}
      data-cell={layout}
      className={cn("as-cards:max-w-none as-cards:p-0 as-cards:whitespace-normal", CELL_LAYOUT[layout], className)}
    >
      {label ? (
        <>
          <span className="shrink-0 text-xs text-muted-foreground as-table:hidden">{label}</span>
          <div className="min-w-0 as-cards:text-end as-cards:[&_[dir=ltr]]:text-page-end">{children}</div>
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
  const full = "as-cards:col-span-full as-cards:block";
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
