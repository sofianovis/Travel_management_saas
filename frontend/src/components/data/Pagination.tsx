"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Pager under a paged table: "rows a–b of n" and previous / page numbers /
 * next. Pages are 1-based. Arrows point the reading way (RTL: next is left).
 */
export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);

  return (
    <nav aria-label="التنقل بين الصفحات" className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-sm">
      <p className="text-muted-foreground">
        عرض <span className="font-bold text-foreground">{first}</span>–<span className="font-bold text-foreground">{last}</span> من{" "}
        <span className="font-bold text-foreground">{total}</span>
      </p>
      {pages > 1 && (
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" onClick={() => onPageChange(page - 1)} disabled={page <= 1} aria-label="الصفحة السابقة">
            <ChevronRight aria-hidden />
          </Button>
          {pageWindow(page, pages).map((p, i) =>
            p === null ? (
              <span key={`gap-${i}`} className="px-1 text-muted-foreground" aria-hidden>
                …
              </span>
            ) : (
              <Button
                key={p}
                variant={p === page ? "default" : "ghost"}
                size="icon"
                onClick={() => onPageChange(p)}
                aria-label={`الصفحة ${p}`}
                aria-current={p === page ? "page" : undefined}
              >
                {p}
              </Button>
            ),
          )}
          <Button variant="outline" size="icon" onClick={() => onPageChange(page + 1)} disabled={page >= pages} aria-label="الصفحة التالية">
            <ChevronLeft aria-hidden />
          </Button>
        </div>
      )}
    </nav>
  );
}

/** Page numbers to show: the first, the last and two around the current one; null is a gap. */
export function pageWindow(page: number, pages: number): Array<number | null> {
  const shown = new Set([1, pages, page - 1, page, page + 1].filter((p) => p >= 1 && p <= pages));
  const sorted = [...shown].sort((a, b) => a - b);
  const result: Array<number | null> = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) result.push(null);
    result.push(p);
  });
  return result;
}
