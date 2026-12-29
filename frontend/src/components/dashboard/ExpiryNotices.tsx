"use client";

import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import { dayFirst } from "@/lib/format";
import type { ExpiryNotice } from "@/lib/licence";
import { cn } from "cn";

/**
 * The licence or insurance that ends soon, or has ended (phase 1, piece 5).
 * Shown to the agency's admins, who renew them and update the date in Settings.
 */
export function ExpiryNotices({ notices }: { notices: ExpiryNotice[] }) {
  const t = useTranslations("dashboard.expiry");
  if (notices.length === 0) return null;
  // Red once a date has passed; amber while there is still time.
  const ended = notices.some((notice) => notice.days < 0);
  return (
    <div
      role="status"
      className={cn(
        "mb-6 flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between",
        ended ? "border-red-200 bg-red-50 text-red-900" : "border-amber-200 bg-amber-50 text-amber-900",
      )}
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden />
        <div className="space-y-1 text-sm">
          {notices.map(({ document, date, days }) => (
            <p key={document} className="font-bold">
              {t.rich(`${document}.${days < 0 ? "ended" : days === 0 ? "today" : "soon"}`, {
                date: dayFirst(date),
                days,
                // The date in one piece, read left to right in both languages.
                day: (chunks) => (
                  <bdi dir="ltr" className="whitespace-nowrap">
                    {chunks}
                  </bdi>
                ),
              })}
            </p>
          ))}
          <p>{t("help")}</p>
        </div>
      </div>
      <Button asChild variant="outline" size="sm" className="shrink-0 bg-card">
        <Link href="/settings?section=licence">{t("action")}</Link>
      </Button>
    </div>
  );
}
