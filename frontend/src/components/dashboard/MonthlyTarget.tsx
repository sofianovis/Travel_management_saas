import { Target } from "lucide-react";
import { useTranslations } from "use-intl";
import { useMoney } from "@/lib/i18n/use-money";

const CIRCLE = "M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831";

/** How far this month's money is from the agency's monthly target (settings page). */
export function MonthlyTarget({
  collected,
  target,
  failed,
}: {
  /** Undefined until they are read. */ collected?: number;
  target?: number;
  failed: boolean;
}) {
  const t = useTranslations();
  const money = useMoney();
  const known = collected !== undefined && target !== undefined;
  // The real percentage is written, the ring stops at full.
  const percent = known ? Math.max(0, Math.round((collected / target) * 100)) : 0;
  return (
    <section aria-label={t("dashboard.target.label")} className="rounded-2xl bg-linear-to-br from-primary to-primary-hover p-6 text-white shadow-lg">
      <h2 className="mb-5 flex items-center gap-2 text-lg font-bold">
        <Target aria-hidden className="size-5" /> {t("dashboard.target.title")}
      </h2>
      <div className="relative mx-auto mb-4 flex size-32 items-center justify-center">
        <svg aria-hidden className="absolute inset-0 size-full" viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth="3">
          <path className="text-white/25" d={CIRCLE} />
          {percent > 0 && <path strokeDasharray={`${Math.min(percent, 100)}, 100`} d={CIRCLE} />}
        </svg>
        <span className="text-2xl font-black">
          <span className="sr-only">{t("dashboard.target.percent")}</span>
          <bdi>{known ? t("common.percent", { value: String(percent) }) : "—"}</bdi>
        </span>
      </div>
      {!known && failed && <p className="text-center text-sm">{t("common.reading.noNumber")}</p>}
      {known && (
        <>
          <p className="text-center text-sm">
            {t.rich("dashboard.target.reached", { amount: money(collected), b: (chunks) => <strong>{chunks}</strong> })}
          </p>
          <p className="text-center text-sm">{t("dashboard.target.goal", { amount: money(target) })}</p>
        </>
      )}
    </section>
  );
}
