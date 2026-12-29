"use client";

import { useEffect, useState, type ReactNode } from "react";
import { TriangleAlert, UserSearch } from "lucide-react";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import { useCustomerMatch, type TypedPerson } from "@/lib/api/queries";
import { dayFirst } from "@/lib/format";
import { usableDay } from "@/lib/forms/typed";

export type DocumentHolder = { id: string; name: string };

/** The value once typing has stopped for 300 ms, like the customer picker's search. */
function useSettled(value: string): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), 300);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
}

/**
 * Warns, while a customer form is typed, that its passport or national number
 * already belongs to another customer of the agency (phase 1, piece 2), and
 * offers to go to that file instead. Saving refuses the number anyway; this
 * only saves typing a whole file for nothing.
 */
export function DuplicateWarning({
  passport,
  nin = "",
  except,
  actionLabel,
  onAction,
}: {
  passport: string;
  nin?: string;
  /** The customer being edited, who keeps their own numbers. */
  except: string | null;
  actionLabel: string;
  onAction: (holder: DocumentHolder) => void;
}) {
  const t = useTranslations("customers.duplicate");
  const { data } = useCustomerMatch({ passport: useSettled(passport.trim()), nin: useSettled(nin.trim()) }, except);

  // One line per customer: both numbers usually belong to the same person.
  const holders = new Map<string, { holder: DocumentHolder; fields: Array<"passport" | "nin"> }>();
  for (const field of ["passport", "nin"] as const) {
    const holder = data?.[field];
    if (holder) holders.set(holder.id, { holder, fields: [...(holders.get(holder.id)?.fields ?? []), field] });
  }

  return (
    // Always in the page, so screen readers announce the warning when it appears.
    <div role="status" aria-live="polite">
      {[...holders.values()].map(({ holder, fields }) => (
        <div
          key={holder.id}
          className="mt-4 flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="flex items-start gap-2">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              <span className="font-bold">{t(fields.length === 2 ? "both" : fields[0], { name: holder.name })}</span> {t("hint")}
            </span>
          </p>
          <Button type="button" size="sm" variant="outline" className="shrink-0 bg-white" onClick={() => onAction(holder)}>
            {actionLabel}
          </Button>
        </div>
      ))}
    </div>
  );
}

/** What identifies someone, in the texts of a customer form. */
type TypedFile = Required<TypedPerson>;

/** Numbers, dates and Latin names keep their direction inside an Arabic line, and are never cut. */
const v = (chunks: ReactNode) => <bdi className="font-bold whitespace-nowrap">{chunks}</bdi>;

/**
 * Points out, while a new file is typed, a customer who looks like the same
 * person: the same name, however it is spelled, and neither the birth date
 * nor the phone tells them apart. Two people can share a name, so staff
 * decide, and nothing stops the save.
 */
export function SimilarWarning({
  typed,
  actionLabel,
  onAction,
  className,
}: {
  typed: TypedFile;
  className?: string;
  actionLabel: string;
  onAction: (customer: DocumentHolder) => void;
}) {
  const t = useTranslations("customers.similar");
  // One text, so that all of it settles together.
  const settled = JSON.parse(useSettled(JSON.stringify(typed))) as TypedFile;
  // A date half typed is not known yet.
  const person = { ...settled, dateOfBirth: usableDay(settled.dateOfBirth) };
  const named = person.name !== "" || person.nameLatin !== "";
  const { data } = useCustomerMatch(named ? person : {}, null);
  const [others, setOthers] = useState<readonly string[]>([]);
  // One at a time: the next one once staff say this is another person.
  const similar = named ? data?.similar.find(({ id }) => !others.includes(id)) : undefined;

  return (
    <div role="status" aria-live="polite" className={className}>
      {similar && (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <UserSearch className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div className="space-y-2">
            <p>
              <span className="font-bold">{t.rich("title", { name: similar.name, v })}</span>{" "}
              {similar.phone && t.rich("phone", { phone: similar.phone, v: (chunks) => <bdi dir="ltr">{v(chunks)}</bdi> })}{" "}
              {similar.dateOfBirth && t.rich("birth", { date: dayFirst(similar.dateOfBirth), v })}{" "}
              {similar.passport && t.rich("passport", { passport: similar.passport, v })}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" className="bg-white" onClick={() => onAction(similar)}>
                {actionLabel}
              </Button>
              <Button type="button" variant="outline" size="sm" className="bg-white" onClick={() => setOthers([...others, similar.id])}>
                {t("another")}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
