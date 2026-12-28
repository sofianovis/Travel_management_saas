"use client";

import Link from "next/link";
import { Loader2, Save } from "lucide-react";
import { useTranslations } from "use-intl";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { namesOf } from "@/lib/import/lines";
import { inGroup, type DraftLine } from "@/lib/import/review";
import type { ImportLines } from "./use-import-lines";

/**
 * Under the list, and always in view: how many lines are ready, and the button
 * that saves them. On a phone it stays at the end of the page while lines are
 * left to check, or it would hide the values being compared.
 */
export function SaveBar<L extends DraftLine>({ list, onAgain }: { list: ImportLines<L>; onAgain: () => void }) {
  const t = useTranslations("imports");
  const { counts, sendable, saving, checkFailed, unsaved } = list;
  const noArabic = list.reviewed.filter(({ line, status }) => inGroup("ready", status) && namesOf(line.values).arabic === "").length;

  return (
    <section
      aria-label={t("save.title")}
      className={cn(
        "sticky bottom-[calc(var(--bottom-bar)+0.75rem)] z-30 mt-6 rounded-2xl border border-gray-200 bg-card p-4 shadow-lg",
        counts.todo > 0 && "max-md:static",
      )}
    >
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0 space-y-1 text-sm">
          <p role="status" className="flex flex-wrap gap-x-4 gap-y-1 font-medium">
            {saving ? (
              t("save.saving", saving)
            ) : (
              <>
                <span className="text-green-800">{t("save.ready", { count: counts.ready })}</span>
                {counts.todo > 0 && <span className="text-amber-900">{t("save.todo", { count: counts.todo })}</span>}
                {counts.out > 0 && <span className="text-gray-600">{t("save.out", { count: counts.out })}</span>}
                {counts.saved > 0 && <span className="text-gray-600">{t("save.saved", { count: counts.saved })}</span>}
              </>
            )}
          </p>
          {noArabic > 0 && <p className="text-xs text-gray-600">{t("save.noArabic", { count: noArabic })}</p>}
          {counts.ready > 0 && counts.todo > 0 && <p className="text-xs text-gray-600">{t("save.todoLater")}</p>}
          {checkFailed && (
            <p role="alert" className="flex flex-wrap items-center gap-2 text-xs text-destructive">
              {t("checkFailed")}
              <Button type="button" variant="outline" size="sm" onClick={list.askAgain}>
                {t("retry")}
              </Button>
            </p>
          )}
        </div>
        {unsaved || saving ? (
          /* It waits until the API has answered about every line: it would save only some of them. */
          <Button
            type="button"
            size="lg"
            disabled={counts.ready === 0 || sendable < counts.ready || saving !== null}
            onClick={() => void list.save()}
          >
            {saving ? <Loader2 className="animate-spin" aria-hidden /> : <Save aria-hidden />}
            {counts.ready > 0 ? t("save.button", { count: counts.ready }) : t("save.nothing")}
          </Button>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium">{t("finished")}</span>
            <Button type="button" variant="outline" onClick={onAgain}>
              {t("again")}
            </Button>
            <Button asChild>
              <Link href="/customers">{t("see")}</Link>
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
