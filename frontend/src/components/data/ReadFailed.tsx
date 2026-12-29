import type { ReactNode } from "react";
import { RefreshCw } from "lucide-react";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api/client";
import { useReadAgain } from "@/lib/api/reading";
import { cn } from "cn";

/**
 * In place of a list or a number that could not be read: says so, never
 * "nothing here", with a button to try again. `error`: left out when the
 * server refused, which would not change by asking again.
 */
export function ReadFailed({ error, className, children }: { error?: unknown; className?: string; children?: ReactNode }) {
  const t = useTranslations("common.reading");
  const readAgain = useReadAgain();
  const final = error instanceof ApiError && error.status >= 400 && error.status < 500;
  return (
    <div role="alert" className={cn("flex flex-col items-center gap-3 py-8 text-center text-sm text-muted-foreground", className)}>
      <p>{children ?? t("noList")}</p>
      {!final && (
        <Button type="button" variant="outline" size="sm" onClick={readAgain}>
          <RefreshCw aria-hidden /> {t("again")}
        </Button>
      )}
    </div>
  );
}
