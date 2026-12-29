import type { ReactNode } from "react";

/**
 * A list that holds nothing at all: says so, and offers the first entry.
 * Not for a search or a filter without a result, which has its own words.
 */
export function NothingYet({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <div className="px-4 py-4 text-center">
      <p className="text-sm font-bold text-gray-700">{text}</p>
      {children && <div className="mt-4 flex flex-wrap items-center justify-center gap-3">{children}</div>}
    </div>
  );
}
