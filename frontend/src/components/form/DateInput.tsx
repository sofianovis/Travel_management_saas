"use client";

import { useState, type ComponentProps } from "react";
import { Input } from "@/components/ui/input";
import { FIRST_DAY, isUsableDay, LAST_DAY, UNFINISHED_DATE } from "@/lib/forms/typed";
import { useLongDate } from "@/lib/i18n/use-long-date";
import { cn } from "cn";

type DateInputProps = Omit<ComponentProps<typeof Input>, "value" | "onChange" | "type"> & {
  /** "YYYY-MM-DD", or "" without a date. */
  value: string;
  onChange: (value: string) => void;
  /** What Escape gives back, where it does (Cell). */
  stored?: string;
};

/**
 * A date. While the year is being typed ("2", "20", "202") the browser gives
 * the years 2, 20 and 202: nothing is passed on until the date is one people
 * mean. Left unfinished, it is passed on as it is (or as UNFINISHED_DATE),
 * so the form says so: the browser alone would send no date, without a word.
 */
export function DateInput({ value, onChange, onBlur, onKeyDown, stored, ...props }: DateInputProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? value;

  const finish = (input: HTMLInputElement) => {
    const typed = input.value || (input.validity.badInput ? UNFINISHED_DATE : "");
    setDraft(null);
    if (typed !== value) onChange(typed);
  };

  return (
    <Input
      min={FIRST_DAY}
      max={LAST_DAY}
      {...props}
      type="date"
      // The browser keeps the part already typed: it must not be written over.
      value={shown === UNFINISHED_DATE ? "" : shown}
      onChange={(event) => {
        const day = event.target.value;
        const whole = isUsableDay(day) || (day === "" && !event.target.validity.badInput);
        setDraft(whole ? null : day);
        if (whole) onChange(day);
      }}
      onBlur={(event) => {
        finish(event.target);
        onBlur?.(event);
      }}
      // Enter sends the form, or saves the field, with what is on screen.
      onKeyDown={(event) => {
        if (event.key === "Enter") finish(event.currentTarget);
        if (event.key === "Escape" && stored !== undefined) {
          setDraft(null);
          // The parts typed of an unfinished date are the browser's: React sees nothing to change.
          event.currentTarget.value = "";
          event.currentTarget.value = stored;
        }
        onKeyDown?.(event);
      }}
    />
  );
}

/** Under a date: the same in words, so that the day and the month are never mixed up. */
export function DateRead({ value, className }: { value: string; className?: string }) {
  const inWords = useLongDate({ weekday: true });
  if (!isUsableDay(value)) return null;
  return <p className={cn("text-xs text-muted-foreground", className)}>{inWords(value)}</p>;
}
