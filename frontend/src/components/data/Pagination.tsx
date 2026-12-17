"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "use-intl";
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
  const t = useTranslations("common.pagination");
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);

  return (
    <nav aria-label={t("label")} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-sm">
      <p className="text-muted-foreground">
        {t.rich("range", {
          first: String(first),
          last: String(last),
          total: String(total),
          b: (chunks) => <span className="font-bold text-foreground">{chunks}</span>,
        })}
      </p>
      {pages > 1 && (
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" onClick={() => onPageChange(page - 1)} disabled={page <= 1} aria-label={t("previous")}>
            <ChevronLeft aria-hidden className="rtl:rotate-180" />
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
                aria-label={t("page", { page: String(p) })}
                aria-current={p === page ? "page" : undefined}
              >
                {p}
              </Button>
            ),
          )}
          <Button variant="outline" size="icon" onClick={() => onPageChange(page + 1)} disabled={page >= pages} aria-label={t("next")}>
            <ChevronRight aria-hidden className="rtl:rotate-180" />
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
