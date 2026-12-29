import { useState, type ComponentProps, type ReactNode } from "react";
import { ArrowDownUp, ChevronDown, Square, SquareCheck } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "cn";
import { FilterSelect } from "./FilterSelect";
import { ReadFailed } from "./ReadFailed";
import { useFits } from "./use-fits";

/*
 * A table that turns into cards where it has no room for its columns: each
 * row becomes a card, and each cell a "label: value" line.
 *
 * It follows the width of its own container, not of the screen, so it also
 * works beside the sidebar on tablets and inside dialogs: the variants
 * "as-cards:" and "as-table:" (globals.css). The markup is written once:
 * nothing is duplicated for screen readers.
 *
 * A long list gives its rows a `short` form: two lines each instead of a card,
 * and the card's lines under them once the row is pressed.
 *
 * Should a table still be wider than its container, it scrolls sideways and
 * the buttons at the end of the rows stay in view.
 *
 * The column names stay at the top of the screen while the rows scroll. For
 * that, nothing around the table may hide its overflow ("overflow-clip" is fine).
 */

/** The column names, once they stay: over the rows, with a line of their own under them. One pixel up, or a row shows above them on some screens. */
const NAMES_STAY =
  "as-table:data-fits:[&_[data-slot=table-container]]:overflow-x-clip as-table:data-fits:[&_thead_th]:sticky as-table:data-fits:[&_thead_th]:top-[calc(var(--list-top)-1px)] as-table:data-fits:[&_thead_th]:z-10 as-table:data-fits:[&_thead_th]:bg-card as-table:data-fits:[&_thead_th]:shadow-[inset_0_-1px_0_var(--color-border)]";

/**
 * `toolbar` is shown only with cards, which have no header row: put sorting and "select all" there.
 * `wide`: a table with many columns, shown as cards until there are 60rem for it instead of 48;
 * `small`: one with few, which only needs 32.
 * `namesStay`: false in a window that scrolls as a whole, whose margin the rows would show through.
 */
export function CardTable({
  toolbar,
  toolbarClassName,
  wide = false,
  small = false,
  namesStay = true,
  className,
  children,
}: {
  toolbar?: ReactNode;
  /** "max-md:hidden" when phones have all of it with the filters (ListFilters). */
  toolbarClassName?: string;
  wide?: boolean;
  small?: boolean;
  namesStay?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const [box, fits] = useFits();
  return (
    <div ref={box} className={cn(wide ? "@container/wide-table" : small ? "@container/small-table" : "@container/table", className)}>
      <div data-fits={(namesStay && fits) || undefined} className={NAMES_STAY}>
        {toolbar && (
          <div className={cn("flex flex-wrap items-center gap-3 border-b border-gray-100 px-3 py-1.5 as-table:hidden", toolbarClassName)}>
            {toolbar}
          </div>
        )}
        {/* The title above the row buttons stays with them. */}
        <Table className="as-cards:block as-table:[&:has([data-cell=actions])_th:last-child]:sticky as-table:[&:has([data-cell=actions])_th:last-child]:end-0 as-table:[&:has([data-cell=actions])_th:last-child]:bg-card">
          {children}
        </Table>
      </div>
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

/** Cards stand side by side once two fit; `short`: the rows have a short form, one under the other. */
export function CardTableBody({ short = false, ...props }: ComponentProps<typeof TableBody> & { short?: boolean }) {
  return (
    <TableBody
      {...props}
      className={cn(
        // What the keyboard goes to is not left under the column names.
        "as-table:[&_:is(a,button,input)]:scroll-mt-[calc(var(--list-top)+3rem)]",
        short ? "as-cards:block" : "grid-cols-1 as-cards:grid as-cards:items-start as-cards:gap-3 as-cards:p-3 @xl:grid-cols-2",
      )}
    />
  );
}

/** A row in two lines: who and how much, then what, when and what is wrong with the money. */
export interface ShortRow {
  icon: ReactNode;
  title: ReactNode;
  amount: ReactNode;
  line: ReactNode;
  note?: ReactNode;
  /** The record has a page of its own: a press goes there, and an arrow beside opens the row. `label` names that arrow. */
  page?: { href: string; label: string };
  /** While rows are being ticked, a press ticks this one instead of opening it. */
  tick?: { on: boolean; toggle: () => void };
}

/** A line of a list that is pressed as a whole. */
export const PRESSED =
  "flex items-center gap-3 px-4 py-2 text-start outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";

const Arrow = ({ open }: { open: boolean }) => (
  <ChevronDown aria-hidden className={cn("size-4 shrink-0 text-gray-400 transition-transform", open && "rotate-180")} />
);

/** The two lines themselves, after the icon or the box to tick. */
function ShortLines({ icon, title, amount, line, note, tick }: ShortRow) {
  return (
    <>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-600">
        {tick ? tick.on ? <SquareCheck aria-hidden className="size-5 text-gray-900" /> : <Square aria-hidden className="size-5" /> : icon}
      </span>
      <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-0.5">
        <span className="truncate text-sm font-bold text-gray-900">{title}</span>
        <span className="text-end text-sm whitespace-nowrap text-gray-900">{amount}</span>
        <span className="truncate text-xs text-gray-600">{line}</span>
        <span className="text-end text-xs whitespace-nowrap text-gray-600">{note}</span>
      </span>
    </>
  );
}

/** A row with a `short` form. In a table, its columns as usual. */
export function ShortCardRow({ short, className, children, ...props }: ComponentProps<typeof TableRow> & { short: ShortRow }) {
  const [opened, setOpened] = useState(false);
  const { tick, page } = short;
  const open = opened && !tick;
  return (
    <TableRow
      {...props}
      className={cn(
        "bg-card hover:bg-muted has-aria-expanded:bg-muted as-cards:block as-cards:px-4",
        // What the keyboard goes to is not left under the search, which stays at the top (ListFilters).
        "max-md:[&_:is(a,button)]:scroll-mt-[max(4rem,var(--list-top)+0.5rem)]",
        open ? "as-cards:pb-4" : "as-cards:[&>td:not([data-cell=short])]:hidden",
        className,
      )}
    >
      <TableCell data-cell="short" className="as-table:hidden as-cards:-mx-4 as-cards:block as-cards:p-0 as-cards:whitespace-normal">
        {page && !tick ? (
          <div className="flex items-stretch">
            <Link href={page.href} className={cn(PRESSED, "min-w-0 flex-1 pe-0")}>
              <ShortLines {...short} />
            </Link>
            <button
              type="button"
              aria-expanded={open}
              aria-label={page.label}
              onClick={() => setOpened(!open)}
              className={cn(PRESSED, "justify-center text-gray-500")}
            >
              <Arrow open={open} />
            </button>
          </div>
        ) : (
          <button
            type="button"
            {...(tick ? { "aria-pressed": tick.on, onClick: tick.toggle } : { "aria-expanded": open, onClick: () => setOpened(!open) })}
            className={cn(PRESSED, "w-full")}
          >
            <ShortLines {...short} />
            {!tick && <Arrow open={open} />}
          </button>
        )}
      </TableCell>
      {children}
    </TableRow>
  );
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
  className,
}: {
  columns: ReadonlyArray<{ value: T; label: string }>;
  sort: { sort: T; direction: "asc" | "desc" };
  onSort: (sort: T) => void;
  className?: string;
}) {
  const t = useTranslations("common.sort");
  // A column without a header of its own (e.g. "newest first") is kept as a choice while it is the current one.
  const options = columns.some((c) => c.value === sort.sort) ? columns : [{ value: sort.sort, label: t("default") }, ...columns];
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <FilterSelect label={t("label")} value={sort.sort} options={options} onChange={(value) => value !== sort.sort && onSort(value as T)} />
      <Button type="button" variant="outline" onClick={() => onSort(sort.sort)}>
        <ArrowDownUp aria-hidden /> {sort.direction === "asc" ? t("ascending") : t("descending")}
      </Button>
    </div>
  );
}
