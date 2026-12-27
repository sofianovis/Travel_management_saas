"use client";

import { useId } from "react";
import { Plus, X } from "lucide-react";
import { useTranslations } from "use-intl";
import { AmountInput, AmountRead } from "@/components/form/AmountInput";
import { DateInput, DateRead } from "@/components/form/DateInput";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { isolatedDay } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { cn } from "cn";
import { isPastLastDay, MAX_PAYMENTS, MAX_ROWS, propose, readRows, toRows, type PaymentRow, type PlanRules } from "@/lib/umrah/instalments";

interface InstalmentsEditorProps {
  rows: readonly PaymentRow[];
  onChange: (rows: PaymentRow[]) => void;
  rules: PlanRules;
  /** Missing from the deposit: proposed for today. */
  now?: number;
  /** Someone tried to save: also says what is still empty. */
  checked: boolean;
}

/**
 * The dates and amounts of what is left to pay, one line each. The last line
 * takes the rest, so staff never have to add up.
 */
export function InstalmentsEditor({ rows, onChange, rules, now = 0, checked }: InstalmentsEditorProps) {
  const t = useTranslations("umrahTerms.plan");
  const money = useMoney();
  const countId = useId();
  const { left, today, lastDay, mayExtend } = rules;
  const { rest, problems } = readRows(rows, rules);
  const extended = mayExtend && rows.some(({ dueOn }) => isPastLastDay(dueOn, rules));

  const set = (index: number, next: Partial<PaymentRow>) => onChange(rows.map((row, i) => (i === index ? { ...row, ...next } : row)));
  const split = (count: number) => onChange(toRows(propose({ left, now, count, from: today, until: lastDay })));

  return (
    <div className="space-y-3">
      {lastDay >= today && (
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor={countId} className="text-sm font-medium">
            {t("count")}
          </label>
          <Select value={rows.length <= MAX_PAYMENTS ? String(rows.length) : ""} onValueChange={(count) => split(Number(count))}>
            <SelectTrigger id={countId} className="w-20 bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Array.from({ length: MAX_PAYMENTS }, (_, i) => String(i + 1)).map((count) => (
                <SelectItem key={count} value={count}>
                  {count}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="min-w-48 flex-1 text-xs text-muted-foreground">{t("countHelp")}</p>
        </div>
      )}

      <ol className="divide-y rounded-xl border">
        {rows.map((row, i) => {
          const number = String(i + 1);
          const last = i === rows.length - 1;
          const problem = problems[i];
          // Empty fields are only pointed out once someone tries to save.
          const shown = problem && (checked || (problem === "date" ? row.dueOn !== "" : problem !== "amount" || row.amount !== "")) ? problem : null;
          const errorId = `${countId}-${i}`;
          return (
            <li key={i} className="p-3">
              {/* On a phone the amount goes under the date: side by side, it would be cut. */}
              <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap sm:gap-3">
                <DateInput
                  value={row.dueOn}
                  onChange={(dueOn) => set(i, { dueOn })}
                  aria-label={t("date", { number })}
                  aria-invalid={shown !== null && shown !== "amount"}
                  aria-describedby={shown ? errorId : undefined}
                  className="h-10 w-40 shrink-0 bg-card"
                />
                {last ? (
                  <p className="order-last basis-full text-sm sm:order-none sm:flex-1 sm:basis-0">
                    <span className="text-muted-foreground">{t("rest")}</span>{" "}
                    <b className={cn("whitespace-nowrap", rest <= 0 && "text-destructive")}>{money(rest)}</b>
                  </p>
                ) : (
                  <AmountInput
                    value={row.amount}
                    onChange={(amount) => set(i, { amount })}
                    aria-label={t("amount", { number })}
                    aria-invalid={shown === "amount"}
                    aria-describedby={shown ? errorId : undefined}
                    className="order-last h-10 basis-full bg-card sm:order-none sm:max-w-48 sm:flex-1 sm:basis-0"
                  />
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={rows.length === 1}
                  onClick={() => onChange(rows.filter((_, other) => other !== i))}
                  aria-label={t("remove", { number })}
                  title={t("remove", { number })}
                  className="ms-auto"
                >
                  <X aria-hidden />
                </Button>
              </div>
              {!shown && (
                <div className="mt-1.5 flex flex-wrap gap-x-4 empty:hidden">
                  <DateRead value={row.dueOn} />
                  {!last && <AmountRead value={row.amount} />}
                </div>
              )}
              {shown && (
                <FieldError id={errorId} className="mt-1.5">
                  {t(`problems.${shown}`, { date: isolatedDay(lastDay) })}
                </FieldError>
              )}
            </li>
          );
        })}
      </ol>

      {rest <= 0 && <FieldError>{t("problems.over", { amount: money(left) })}</FieldError>}
      {extended && <p className="text-xs text-orange-700">{t("extended", { date: isolatedDay(lastDay) })}</p>}
      {rows.length < MAX_ROWS && (
        // Before the last one, which goes on taking the rest.
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onChange([...rows.slice(0, -1), { dueOn: "", amount: "" }, ...rows.slice(-1)])}
        >
          <Plus aria-hidden /> {t("add")}
        </Button>
      )}
    </div>
  );
}
