"use client";

import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { TableHead } from "@/components/ui/table";
import { cn } from "cn";

/** A column header that sorts the whole list (on the server), not just this page. */
export function SortHead<T extends string>({
  column,
  label,
  sort,
  onSort,
  className,
}: {
  column: T;
  label: string;
  sort: { sort: T; direction: "asc" | "desc" };
  onSort: (sort: T) => void;
  className?: string;
}) {
  const active = sort.sort === column;
  const Icon = !active ? ArrowUpDown : sort.direction === "asc" ? ArrowUp : ArrowDown;
  return (
    <TableHead aria-sort={active ? (sort.direction === "asc" ? "ascending" : "descending") : "none"} className={className}>
      <button
        type="button"
        onClick={() => onSort(column)}
        className={cn(
          "flex items-center gap-1 rounded py-1.5 outline-none hover:text-gray-900 focus-visible:ring-2 focus-visible:ring-ring",
          active && "font-bold text-gray-900",
        )}
      >
        {label} <Icon aria-hidden className="size-3" />
      </button>
    </TableHead>
  );
}
