import { useId, useRef, useState } from "react";
import { useTranslations } from "use-intl";
import { Input } from "@/components/ui/input";
import { useTyped } from "@/components/ui/window-guard";
import { UNFINISHED_DATE } from "@/lib/forms/typed";
import { cn } from "cn";
import { AmountInput, AmountRead } from "./AmountInput";
import { DateInput, DateRead } from "./DateInput";

/** What a save answers; an ActionResult is one. */
export interface CellSaved {
  ok: boolean;
  /** Why it was refused. */
  reason?: string;
}

/**
 * A small field in a list, saved when left or on Enter. What is refused stays
 * in the field, in red, with the reason (docs/FORMS.md); Escape gives the
 * stored value back.
 */
export function Cell({
  label,
  value,
  onSave,
  check,
  kind = "text",
  className,
  ...inputProps
}: {
  label: string;
  value: string | null;
  onSave: (value: string) => Promise<CellSaved>;
  /** Why the text cannot be saved. */
  check?: (text: string) => string | undefined;
  /** Money, read as people type it, or a day. Both are repeated under the field while typing. */
  kind?: "text" | "amount" | "date";
  className?: string;
  placeholder?: string;
  maxLength?: number;
  /** The last day that can be chosen. */
  max?: string;
  disabled?: boolean;
}) {
  const t = useTranslations("common.fields");
  const errorId = useId();
  const stored = value ?? "";
  // What is being typed; null shows the stored value, so a saved change or a refetch appears by itself.
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  // The latest of the same: a date gives its last word as the field is left, just before it is saved.
  const latest = useRef<string | null>(null);
  const failed = useRef<string | null>(null);

  // A field that has closed (its step is to do again) shows what is stored.
  const typed = inputProps.disabled ? null : draft;
  const pending = typed !== null && typed !== stored;
  const problem = pending && !saving ? refused : null;
  // While it is being saved the window may close: a refusal is also said in a toast.
  useTyped(pending && !saving);

  const type = (text: string | null) => {
    latest.current = text;
    failed.current = null;
    setDraft(text);
    setRefused(null);
  };
  const refuse = (text: string, reason: string) => {
    failed.current = text;
    setRefused(reason);
  };

  const commit = async () => {
    const text = latest.current?.trim();
    if (text === undefined || saving) return;
    if (text === stored) return type(null);
    // Refused already: passing through the field again does not send it again.
    if (text === failed.current) return;
    const wrong = text === UNFINISHED_DATE ? t("dateNeeded") : check?.(text);
    if (wrong) return refuse(text, `${t("notSaved")} ${wrong}`);
    setSaving(true);
    const saved = await onSave(text);
    setSaving(false);
    if (saved.ok) type(null);
    else refuse(text, saved.reason ?? t("notSaved"));
  };

  const input = {
    ...inputProps,
    "aria-label": label,
    "aria-invalid": problem !== null,
    "aria-describedby": problem === null ? undefined : errorId,
    // Escape gives the stored value back: the window around must not take it (dialog.tsx).
    "data-own-escape": pending ? "" : undefined,
    autoComplete: "off",
    value: typed ?? stored,
    readOnly: saving,
    onBlur: () => void commit(),
    onKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (event.key === "Escape") type(null);
      if (event.key !== "Enter") return;
      failed.current = null;
      event.currentTarget.blur();
    },
    className: cn("h-8 bg-card px-2 text-center text-xs", saving && "opacity-60", className),
  };

  return (
    <>
      {kind === "amount" ? (
        <AmountInput {...input} onChange={type} />
      ) : kind === "date" ? (
        <DateInput {...input} stored={stored} dir="ltr" onChange={type} />
      ) : (
        <Input {...input} dir="ltr" onChange={(event) => type(event.target.value)} />
      )}
      {problem !== null && (
        <div id={errorId} role="alert" className={NOTE}>
          <p className="font-bold text-destructive">{problem}</p>
          <p className="mt-0.5 text-muted-foreground">{t("retry")}</p>
        </div>
      )}
      {pending && problem === null && kind === "amount" && <AmountRead value={typed} className={NOTE} />}
      {pending && problem === null && kind === "date" && <DateRead value={typed} className={NOTE} />}
    </>
  );
}

/** Narrow, so a long sentence does not push the columns after it off the screen. */
const NOTE = "mt-1 max-w-44 text-xs whitespace-normal @max-3xl/table:ms-auto";
