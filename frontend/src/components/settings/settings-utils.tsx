import type { ReactNode } from "react";
import type { QueryKey } from "@tanstack/react-query";
import { queryKeys } from "@/lib/api/queries";

/** A branch or staff change shows in both lists and in the log. */
export const TEAM_KEYS: QueryKey[] = [queryKeys.branches, queryKeys.staff, queryKeys.activity];

/** A titled white block of the settings page. */
export function Section({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-gray-100 bg-card shadow-sm" aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 bg-muted/50 p-5">
        <div>
          <h2 className="text-base font-bold text-gray-800">{title}</h2>
          {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
