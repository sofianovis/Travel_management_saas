import { dayFirst, formatDateTime } from "@/lib/format";

/** A day, on the screen or on paper: "27/12/2026", always in one piece and in this order. A dash when there is none. */
export function Day({ date, className }: { date: string | null | undefined; className?: string }) {
  if (!date) return "—";
  return (
    <bdi dir="ltr" className={className} style={{ whiteSpace: "nowrap" }}>
      {dayFirst(date)}
    </bdi>
  );
}

/** A day and its time in Algeria, from a timestamp: "27/12/2026 09:30". */
export function DayTime({ at }: { at: string }) {
  return (
    <bdi dir="ltr" style={{ whiteSpace: "nowrap" }}>
      {formatDateTime(at)}
    </bdi>
  );
}
