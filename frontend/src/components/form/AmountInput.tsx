"use client";

import { useState, type ComponentProps } from "react";
import { useLocale } from "use-intl";
import { Input } from "@/components/ui/input";
import { readAmount } from "@/lib/forms/typed";
import { amountInWords } from "@/lib/i18n/amount-words";
import { toLanguage } from "@/lib/i18n/config";
import { useMoney } from "@/lib/i18n/use-money";
import { cn } from "cn";

type AmountInputProps = Omit<ComponentProps<typeof Input>, "value" | "onChange" | "type" | "inputMode" | "dir"> & {
  /** As the API reads it: "185000", "1250.5". A text that is not an amount stays as typed, for the form to refuse. */
  value: string;
  onChange: (value: string) => void;
};

/**
 * An amount, typed as people write it: "185.000", "185 000", "١٨٥٠٠٠". The
 * text stays as typed on screen; the form around gets the amount itself.
 */
export function AmountInput({ value, onChange, ...props }: AmountInputProps) {
  const [text, setText] = useState(value);
  return (
    <Input
      placeholder="0"
      autoComplete="off"
      {...props}
      inputMode="decimal"
      dir="ltr"
      // Changed from outside (a price filled in, a form emptied): that is what is shown.
      value={readAmount(text) === value ? text : value}
      onChange={(event) => {
        setText(event.target.value);
        onChange(readAmount(event.target.value));
      }}
    />
  );
}

/** Under an amount being typed: what was understood, in figures and, with `words`, in words. A zero too many is seen at once. */
export function AmountRead({ value, words = false, className }: { value: string; words?: boolean; className?: string }) {
  const money = useMoney();
  const language = toLanguage(useLocale().split("-")[0]);
  const amount = Number(value);
  if (!/^\d/.test(value) || !(amount > 0)) return null;
  const written = words ? amountInWords(amount, language) : null;
  return (
    <p className={cn("text-xs text-muted-foreground", className)}>
      <bdi className="font-bold text-foreground">{money(amount)}</bdi>
      {written && <> · {written}</>}
    </p>
  );
}
