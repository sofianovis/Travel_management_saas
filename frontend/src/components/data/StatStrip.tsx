import type { ReactNode } from "react";
import { useTranslations } from "use-intl";

export interface StripNumber {
  label: string;
  /** Undefined while it loads. */
  value?: ReactNode;
  /** A line under it. */
  note?: ReactNode;
}

/** The numbers on top of a list, in one line: phones, where the cards (StatGrid) would hide the list itself. */
export function StatStrip({ numbers, failed = false }: { numbers: readonly StripNumber[]; failed?: boolean }) {
  const t = useTranslations("common.reading");
  return (
    <dl className="mb-3 flex flex-wrap justify-between gap-x-4 gap-y-1.5 rounded-2xl border border-gray-100 bg-card px-4 py-2.5 shadow-sm md:hidden">
      {numbers.map(({ label, value, note }) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="text-sm font-bold whitespace-nowrap text-gray-900">{value ?? (failed ? t("noNumber") : "…")}</dd>
          {note && <dd className="text-xs text-muted-foreground empty:hidden">{note}</dd>}
        </div>
      ))}
    </dl>
  );
}
