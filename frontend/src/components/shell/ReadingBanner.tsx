import { RefreshCw, WifiOff } from "lucide-react";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import { useReadAgain, useReadingTrouble } from "@/lib/api/reading";
import { cn } from "cn";

/**
 * One line above the page while something on it could not be read. It goes
 * away by itself once it is. `inWindow`: at the foot of a window, which hides
 * the page and its line.
 */
export function ReadingBanner({ inWindow = false }: { inWindow?: boolean }) {
  const t = useTranslations("common.reading");
  const trouble = useReadingTrouble();
  const readAgain = useReadAgain();
  if (!trouble) return null;
  return (
    <div
      role="alert"
      data-reading={inWindow ? "window" : "page"}
      className={cn(
        "flex flex-wrap items-center gap-3 border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 print:hidden",
        // The shadow hides what scrolls by under it, in the window's own margin.
        inWindow
          ? "sticky bottom-0 z-20 shrink-0 rounded-lg border shadow-[0_1rem_0_var(--color-popover)]"
          : "sticky top-2 z-30 mb-4 rounded-xl border shadow-sm",
      )}
    >
      <WifiOff aria-hidden className="size-5 shrink-0" />
      <p className="min-w-0 flex-1 basis-60">
        <b>{t("failed")}</b> {!inWindow && t("kept")}
      </p>
      <Button type="button" variant="outline" size="sm" onClick={readAgain}>
        <RefreshCw aria-hidden /> {t("again")}
      </Button>
    </div>
  );
}
