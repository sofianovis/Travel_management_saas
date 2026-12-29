"use client";

import { CalendarClock, Undo2 } from "lucide-react";
import { useTranslations } from "use-intl";
import { Day } from "@/components/data/Day";
import { Button } from "@/components/ui/button";
import { isolatedDay } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { toRows, type PaymentRow, type PlannedPayment, type PlanRules } from "@/lib/umrah/instalments";
import { InstalmentsEditor } from "./InstalmentsEditor";

interface BookingPlanProps {
  /** As the programme's terms propose; empty when they give no date. */
  proposed: readonly PlannedPayment[];
  /** What staff typed instead; null while the proposal is followed. */
  rows: PaymentRow[] | null;
  onChange: (rows: PaymentRow[] | null) => void;
  rules: PlanRules;
  now: number;
  checked: boolean;
}

/** How the rest of a new booking will be paid: the programme's proposal, or what staff agree with the customer. */
export function BookingPlan({ proposed, rows, onChange, rules, now, checked }: BookingPlanProps) {
  const t = useTranslations("umrahTerms.plan");
  const money = useMoney();

  return (
    <section aria-label={t("title")} className="rounded-xl border p-3 sm:p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold">{t("left", { amount: money(rules.left) })}</h3>
        {rows ? (
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>
            <Undo2 aria-hidden /> {t(proposed.length > 0 ? "reset" : "noDates")}
          </Button>
        ) : (
          <Button type="button" variant="outline" size="sm" onClick={() => onChange(toRows(proposed))}>
            <CalendarClock aria-hidden /> {t(proposed.length > 0 ? "change" : "set")}
          </Button>
        )}
      </div>
      {rows ? (
        <InstalmentsEditor rows={rows} onChange={onChange} rules={rules} now={now} checked={checked} />
      ) : proposed.length > 0 ? (
        <ol className="divide-y text-sm">
          {proposed.map(({ dueOn, amount }) => (
            <li key={dueOn} className="flex justify-between gap-3 py-1.5">
              <span className="text-muted-foreground">
                <Day date={dueOn} />
                {dueOn === rules.today && ` · ${t("today")}`}
              </span>
              <b>{money(amount)}</b>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-xs text-muted-foreground">{rules.lastDay ? t("none", { date: isolatedDay(rules.lastDay) }) : t("noDeparture")}</p>
      )}
    </section>
  );
}
