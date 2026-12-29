import type { ReactNode } from "react";

/** Buttons to choose from, under their name. */
export function Choice({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      {/* The buttons carry this name themselves. */}
      <p aria-hidden className="text-sm font-bold">
        {label}
      </p>
      {children}
    </div>
  );
}
