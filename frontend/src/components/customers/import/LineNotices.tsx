"use client";

import type { ReactNode } from "react";
import { TriangleAlert, UserCheck, UserSearch } from "lucide-react";
import { useTranslations } from "use-intl";
import { cn } from "cn";
import { FormAlert } from "@/components/form/FormAlert";
import { Button } from "@/components/ui/button";
import { businessToday, dayFirst, isolated } from "@/lib/format";
import type { DraftLine, ReviewedLine } from "@/lib/import/review";

/** Numbers, dates and Latin names keep their direction inside an Arabic line. */
const v = (chunks: ReactNode) => <bdi className="font-bold">{chunks}</bdi>;
/** The same, never cut at its dashes. */
const whole = (chunks: ReactNode) => <bdi className="font-bold whitespace-nowrap">{chunks}</bdi>;

export function Notice({ icon: Icon, className, children }: { icon: typeof UserCheck; className: string; children: ReactNode }) {
  return (
    <div className={cn("flex items-start gap-2 rounded-lg border p-3 text-sm", className)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0 space-y-2">{children}</div>
    </div>
  );
}

/**
 * What can be done about a customer the agency already has. On the import page
 * their file is opened; while booking, that customer is taken for the booking
 * (`onUse`; null: staff take it back).
 */
export type LineActions = { onOpen: (id: string) => void } | { onUse: (customer: { id: string; name: string } | null) => void };

/**
 * What staff must know about a line before it is saved: the person is already
 * a customer, looks like one, comes twice in the file, or travels with an
 * expired passport. `lineName`: how the list calls a line ("line 12").
 */
export function LineNotices<L extends DraftLine>({
  reviewed: { line, status, match, repeatedOf },
  lineName,
  change,
  actions,
}: {
  reviewed: ReviewedLine<L>;
  lineName: (id: number) => string;
  change: (edit: (line: L) => L) => void;
  actions: LineActions;
}) {
  const t = useTranslations("imports");
  const booking = useTranslations("imports.booking");
  if (status === "skipped" || status === "saved" || line.pending) return null;
  const similar = match?.similar && match.similar.id !== line.notSame ? match.similar : null;
  const expiry = line.problems.passportExpiry ? "" : line.values.passportExpiry;

  return (
    <div className="space-y-2" role="status">
      <FormAlert message={line.refusal} />
      {match?.holder && (
        <Notice icon={UserCheck} className="border-gray-300 bg-gray-50 text-gray-800">
          {"onOpen" in actions ? (
            <>
              <p>{t("known", { name: isolated(match.holder.name) })}</p>
              <Button type="button" variant="outline" size="sm" onClick={() => actions.onOpen(match.holder!.id)}>
                {t("openCustomer")}
              </Button>
            </>
          ) : (
            <p>{booking("known", { name: isolated(match.holder.name) })}</p>
          )}
        </Notice>
      )}
      {!match?.holder && line.same && "onUse" in actions && (
        <Notice icon={UserCheck} className="border-gray-300 bg-gray-50 text-gray-800">
          <p>{booking("same", { name: isolated(line.same.name) })}</p>
          <Button type="button" variant="outline" size="sm" className="bg-white" onClick={() => actions.onUse(null)}>
            {booking("undo")}
          </Button>
        </Notice>
      )}
      {!match?.holder && !line.same && repeatedOf !== undefined && (
        <Notice icon={TriangleAlert} className="border-gray-300 bg-gray-50 text-gray-800">
          <p>{t("repeated", { line: lineName(repeatedOf) })}</p>
        </Notice>
      )}
      {similar && !line.same && (
        <Notice icon={UserSearch} className="border-amber-300 bg-amber-50 text-amber-900">
          <p>
            {t.rich("similar", { name: similar.name, v })} {similar.passport && t.rich("similarPassport", { passport: similar.passport, v: whole })}{" "}
            {similar.dateOfBirth && t.rich("similarBirth", { date: dayFirst(similar.dateOfBirth), v: whole })}
          </p>
          <p>{"onOpen" in actions ? t("similarHint") : booking("similarHint")}</p>
          <div className="flex flex-wrap gap-2">
            {"onOpen" in actions ? (
              <Button type="button" variant="outline" size="sm" className="bg-white" onClick={() => actions.onOpen(similar.id)}>
                {t("openCustomer")}
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="bg-white"
                onClick={() => actions.onUse({ id: similar.id, name: similar.name })}
              >
                {booking("use")}
              </Button>
            )}
            <Button type="button" variant="outline" size="sm" className="bg-white" onClick={() => change((old) => ({ ...old, notSame: similar.id }))}>
              {t("another")}
            </Button>
          </div>
        </Notice>
      )}
      {expiry !== "" && expiry < businessToday() && (
        <Notice icon={TriangleAlert} className="border-red-200 bg-red-50 font-bold text-red-700">
          <p>{t.rich("expired", { date: dayFirst(expiry), v: whole })}</p>
        </Notice>
      )}
    </div>
  );
}
