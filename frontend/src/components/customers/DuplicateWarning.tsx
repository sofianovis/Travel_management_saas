"use client";

import { useEffect, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import { useCustomerMatch } from "@/lib/api/queries";

export type DocumentHolder = { id: string; name: string };

/** The value once typing has stopped for 300 ms, like the customer picker's search. */
function useSettled(value: string) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), 300);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
}

/**
 * Warns, while a customer form is typed, that its passport or national number
 * already belongs to another customer of the agency (phase 1, piece 2), and
 * offers to go to that file instead. Saving refuses the number anyway; this
 * only saves typing a whole file for nothing.
 */
export function DuplicateWarning({
  passport,
  nin = "",
  except,
  actionLabel,
  onAction,
}: {
  passport: string;
  nin?: string;
  /** The customer being edited, who keeps their own numbers. */
  except: string | null;
  actionLabel: string;
  onAction: (holder: DocumentHolder) => void;
}) {
  const t = useTranslations("customers.duplicate");
  const { data } = useCustomerMatch(useSettled(passport.trim()), useSettled(nin.trim()), except);

  // One line per customer: both numbers usually belong to the same person.
  const holders = new Map<string, { holder: DocumentHolder; fields: Array<"passport" | "nin"> }>();
  for (const field of ["passport", "nin"] as const) {
    const holder = data?.[field];
    if (holder) holders.set(holder.id, { holder, fields: [...(holders.get(holder.id)?.fields ?? []), field] });
  }

  return (
    // Always in the page, so screen readers announce the warning when it appears.
    <div role="status" aria-live="polite">
      {[...holders.values()].map(({ holder, fields }) => (
        <div
          key={holder.id}
          className="mt-4 flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="flex items-start gap-2">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              <span className="font-bold">{t(fields.length === 2 ? "both" : fields[0], { name: holder.name })}</span> {t("hint")}
            </span>
          </p>
          <Button type="button" size="sm" variant="outline" className="shrink-0 bg-white" onClick={() => onAction(holder)}>
            {actionLabel}
          </Button>
        </div>
      ))}
    </div>
  );
}
