"use client";

import type { ReactNode } from "react";
import { ArrowLeft, Check, RotateCcw } from "lucide-react";
import { useTranslations } from "use-intl";
import { FormAlert } from "@/components/form/FormAlert";
import { Button } from "@/components/ui/button";
import type { PassportField } from "@/lib/api/types";
import { isolated } from "@/lib/format";
import { PASSPORT_FIELDS, sameValue, trustedValues } from "@/lib/forms/passport";
import type { ImportField } from "@/lib/import/fields";
import { hasName } from "@/lib/import/lines";
import type { ReviewedLine } from "@/lib/import/review";
import { PassportPhoto, TrustBadge, useReadText } from "../passport-parts";
import { LineField } from "./LineField";
import { LineNotices, type LineActions } from "./LineNotices";
import { StatusBadge } from "./StatusBadge";
import type { PassportBatch, PhotoLine } from "./use-passport-batch";

/** What the photo shows first, in the order it is compared; then what staff add. */
const FIELDS: readonly ImportField[] = [
  "lastNameLatin",
  "firstNameLatin",
  "passport",
  "passportExpiry",
  "dateOfBirth",
  "gender",
  "nationality",
  "phone",
  "lastName",
  "firstName",
];

const isRead = (field: ImportField): field is PassportField => (PASSPORT_FIELDS as readonly string[]).includes(field);

/** "Photo 2: passport.jpg". */
export function useCardTitle() {
  const t = useTranslations("imports.passports");
  return ({ line }: ReviewedLine<PhotoLine>) => t("card", { number: line.id, name: isolated(line.source.name) });
}

/** One photo beside its values: staff compare, correct, and confirm. */
export function PhotoCard({
  reviewed,
  batch,
  saving,
  fixed = false,
  actions,
  notice,
  onNext,
  onConfirm,
}: {
  reviewed: ReviewedLine<PhotoLine>;
  batch: PassportBatch;
  /** The lines are being saved: nothing can be changed. */
  saving: boolean;
  /** Others already depend on this line: it stays as it is. */
  fixed?: boolean;
  /** What can be done about a customer the agency already has. */
  actions: LineActions;
  /** What else staff must know about this passport. */
  notice?: ReactNode;
  onNext: () => void;
  onConfirm: () => void;
}) {
  const t = useTranslations("imports.passports");
  const all = useTranslations("imports");
  const reader = useTranslations("customers.reader");
  const labels = useTranslations("labels");
  const readText = useReadText();
  const cardTitle = useCardTitle();
  const { line, status } = reviewed;
  const { photo, reading } = line;
  const change = (edit: (old: PhotoLine) => PhotoLine) => batch.change(line.id, edit);
  const read = reading ? trustedValues(reading, labels("nationality.algerian")) : {};
  const locked = status === "saved" || status === "skipped" || status === "reading" || saving || fixed;

  // While booking, a customer's own file is used as it is: only a number read wrong can be corrected here.
  const useFile = status === "known" && "onUse" in actions;

  /** The badge of a value that is still the one read; one typed by staff has none. */
  const badge = (field: ImportField) => {
    if (!reading || !isRead(field)) return undefined;
    const { trust } = reading[field];
    const value = line.values[field];
    if (trust === "doubtful") return value === "" ? <TrustBadge trust={trust} /> : undefined;
    return read[field] !== undefined && sameValue(read[field], value) ? <TrustBadge trust={trust} /> : undefined;
  };
  const hint = (field: ImportField) => {
    if (!reading || !isRead(field) || line.values[field] !== "") return undefined;
    const { value, trust } = reading[field];
    if (trust !== "doubtful") return undefined;
    return value === null
      ? reader("unread")
      : reader.rich("unsure", { value: readText(field, value), v: (chunks) => <bdi className="font-bold">{chunks}</bdi> });
  };
  const missing = (field: ImportField) => {
    if (field === "passport") return all("required");
    return field === "lastNameLatin" && !hasName(line.values) ? all("nameRequired") : undefined;
  };

  return (
    <form
      className="space-y-4 p-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (status === "compare") onConfirm();
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="min-w-0 font-bold break-words text-gray-900">{cardTitle(reviewed)}</h3>
        <StatusBadge status={status} />
      </div>

      {line.error && <FormAlert message={line.error} />}
      {photo && !reading && !line.error && status === "fix" && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">{t("unread")}</p>
      )}
      <fieldset disabled={saving || fixed} className="min-w-0">
        <LineNotices reviewed={reviewed} lineName={(id) => t("line", { number: id })} change={change} actions={actions} />
      </fieldset>
      {notice}

      {photo && (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <div className="space-y-2 lg:sticky lg:top-4">
            <PassportPhoto photo={photo} turn={line.turn} className="h-60 sm:h-80 lg:h-96" />
            {status === "compare" && <p className="text-sm text-gray-700">{t("compare")}</p>}
          </div>
          <fieldset disabled={locked} className="grid min-w-0 gap-4 sm:grid-cols-2">
            {FIELDS.map((field) => (
              <fieldset key={field} disabled={useFile && field !== "passport"} className="min-w-0">
                <LineField line={line} field={field} change={change} badge={badge(field)} hint={hint(field)} missing={missing(field)} />
              </fieldset>
            ))}
          </fieldset>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-gray-100 pt-4">
        {status === "failed" && (
          <Button type="button" variant="outline" disabled={saving} onClick={() => batch.again(line)}>
            <RotateCcw aria-hidden /> {t("sendAgain")}
          </Button>
        )}
        {photo && !reading && !locked && (
          <Button type="button" variant="outline" disabled={saving} onClick={() => batch.again(line)}>
            <RotateCcw aria-hidden /> {t("readAgain")}
          </Button>
        )}
        {status === "saved" && line.saved && "onOpen" in actions && (
          <Button type="button" variant="outline" onClick={() => actions.onOpen(line.saved!.id)}>
            {all("openCustomer")}
          </Button>
        )}
        {status === "skipped" ? (
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            onClick={() => change((old) => ({ ...old, skipped: false, pending: old.photo ? undefined : "failed" }))}
          >
            {all("restore")}
          </Button>
        ) : (
          status !== "saved" &&
          status !== "reading" && (
            <Button
              type="button"
              variant="outline"
              disabled={saving || fixed}
              onClick={() => {
                change((old) => ({ ...old, skipped: true, pending: undefined }));
                onNext();
              }}
            >
              {all("leaveOut")}
            </Button>
          )
        )}
        {status === "compare" || status === "fix" || status === "similar" ? (
          <Button type="submit" disabled={status !== "compare" || saving}>
            <Check aria-hidden /> {t("confirm")}
          </Button>
        ) : (
          <Button type="button" onClick={onNext}>
            {t("next")} <ArrowLeft aria-hidden className="ltr:rotate-180" />
          </Button>
        )}
      </div>
    </form>
  );
}
