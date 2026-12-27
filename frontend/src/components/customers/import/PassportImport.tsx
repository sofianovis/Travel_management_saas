"use client";

import { useRef, useState } from "react";
import { ArrowLeft, Check, Loader2, RotateCcw } from "lucide-react";
import { useTranslations } from "use-intl";
import { cn } from "cn";
import { Section } from "@/components/data/Section";
import { FormAlert } from "@/components/form/FormAlert";
import { Button } from "@/components/ui/button";
import type { PassportField } from "@/lib/api/types";
import { isolated } from "@/lib/format";
import { PASSPORT_FIELDS, sameValue, trustedValues } from "@/lib/forms/passport";
import type { ImportField } from "@/lib/import/fields";
import { hasName, namesOf } from "@/lib/import/lines";
import type { ReviewedLine } from "@/lib/import/review";
import { PassportPhoto, TrustBadge } from "../passport-parts";
import { FilePicker } from "./FilePicker";
import { LoseLinesDialog } from "./LoseLinesDialog";
import { LineField } from "./LineField";
import { LineNotices } from "./LineNotices";
import { SaveBar } from "./SaveBar";
import { startAt } from "./start-at";
import { StatusBadge } from "./StatusBadge";
import type { PassportBatch, PhotoLine } from "./use-passport-batch";

const ACCEPT = ".zip,application/zip,application/x-zip-compressed,image/jpeg,image/png,image/webp";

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

/** Names of files not read shown before "and 12 others". */
const NAMES_SHOWN = 5;

/** A group of passport photos (a ZIP, or chosen together): read one by one, compared by staff, then saved together. */
export function PassportImport({ batch, onOpenCustomer }: { batch: PassportBatch; onOpenCustomer: (id: string) => void }) {
  const t = useTranslations("imports.passports");
  const all = useTranslations("imports");
  const card = useRef<HTMLDivElement>(null);
  const [asking, setAsking] = useState(false);
  const { reviewed, ignored, current, saving } = batch;

  if (batch.lines.length === 0) {
    return (
      <Section title={t("title")}>
        <FilePicker
          label={t("choose")}
          hint={t("hint")}
          privacy={t("privacy")}
          accept={ACCEPT}
          multiple
          opening={batch.opening}
          problem={batch.problem}
          onFiles={(files) => void batch.start(files)}
        />
      </Section>
    );
  }

  const total = reviewed.length;
  const done = reviewed.filter(({ status }) => status !== "reading").length;
  const names = ignored.slice(0, NAMES_SHOWN).map(isolated).join(", ");
  const toCard = () => startAt(card);

  return (
    <>
      <Section
        title={t("title")}
        description={
          <span role="status" className="flex items-center gap-2">
            {done < total && <Loader2 className="size-4 animate-spin" aria-hidden />}
            {done < total ? t("progress", { done, total }) : t("allRead", { total })}
          </span>
        }
        action={
          <Button type="button" variant="outline" disabled={saving !== null} onClick={() => (batch.unsaved ? setAsking(true) : batch.reset())}>
            <RotateCcw aria-hidden /> {all("again")}
          </Button>
        }
      >
        {ignored.length > 0 && (
          <p className="border-b border-gray-100 bg-amber-50 px-5 py-3 text-sm break-words text-amber-900">
            {t("ignored", { names: ignored.length > NAMES_SHOWN ? t("andMore", { names, count: ignored.length - NAMES_SHOWN }) : names })}
          </p>
        )}
        <div ref={card} tabIndex={-1} className="scroll-mt-4 outline-none" aria-label={current ? cardTitle(t, current) : undefined}>
          {current ? (
            <PhotoCard
              key={current.line.id}
              reviewed={current}
              batch={batch}
              onOpenCustomer={onOpenCustomer}
              onNext={() => {
                batch.goOn();
                toCard();
              }}
              onConfirm={() => {
                batch.confirm(current.line.id);
                toCard();
              }}
            />
          ) : (
            <div className="flex flex-col items-center gap-3 p-8 text-center text-sm text-muted-foreground">
              <p>{t("nothingOpen")}</p>
              {batch.counts.todo > 0 && (
                <Button type="button" variant="outline" onClick={batch.goOn}>
                  {t("goOn")}
                </Button>
              )}
            </div>
          )}
        </div>
      </Section>

      <div className="mt-6">
        <Section title={t("list")}>
          <ul className="grid gap-2 p-3 sm:grid-cols-2 xl:grid-cols-3">
            {reviewed.map((entry) => {
              const { line, status } = entry;
              const { arabic, latin } = namesOf(line.values);
              return (
                <li key={line.id} className="min-w-0">
                  <button
                    type="button"
                    aria-current={current?.line.id === line.id || undefined}
                    disabled={status === "reading"}
                    onClick={() => {
                      batch.show(line.id);
                      toCard();
                    }}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 rounded-lg border p-3 text-start text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default",
                      current?.line.id === line.id ? "border-primary bg-primary/5" : "border-gray-200 hover:bg-muted/50",
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-gray-900">
                        <bdi>{latin || arabic || t("noName")}</bdi>
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {line.id}. <bdi>{line.source.name}</bdi>
                      </span>
                    </span>
                    <StatusBadge status={status} />
                  </button>
                </li>
              );
            })}
          </ul>
        </Section>
      </div>

      <SaveBar list={batch} onAgain={batch.reset} />
      <LoseLinesDialog
        open={asking}
        onStay={() => setAsking(false)}
        onLeave={() => {
          setAsking(false);
          batch.reset();
        }}
      />
    </>
  );
}

const cardTitle = (t: ReturnType<typeof useTranslations<"imports.passports">>, { line }: ReviewedLine<PhotoLine>) =>
  t("card", { number: line.id, name: isolated(line.source.name) });

/** One photo beside its values: staff compare, correct, and confirm. */
function PhotoCard({
  reviewed,
  batch,
  onOpenCustomer,
  onNext,
  onConfirm,
}: {
  reviewed: ReviewedLine<PhotoLine>;
  batch: PassportBatch;
  onOpenCustomer: (id: string) => void;
  onNext: () => void;
  onConfirm: () => void;
}) {
  const t = useTranslations("imports.passports");
  const all = useTranslations("imports");
  const reader = useTranslations("customers.reader");
  const labels = useTranslations("labels");
  const { line, status } = reviewed;
  const { photo, reading } = line;
  const change = (edit: (old: PhotoLine) => PhotoLine) => batch.change(line.id, edit);
  const read = reading ? trustedValues(reading, labels("nationality.algerian")) : {};
  const locked = status === "saved" || status === "skipped" || status === "reading" || batch.saving !== null;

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
    const shown = field === "gender" && (value === "male" || value === "female") ? labels(`gender.${value}`) : value;
    return shown === null ? reader("unread") : reader.rich("unsure", { value: shown, v: (chunks) => <bdi className="font-bold">{chunks}</bdi> });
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
        <h3 className="min-w-0 font-bold break-words text-gray-900">{cardTitle(t, reviewed)}</h3>
        <StatusBadge status={status} />
      </div>

      {line.error && <FormAlert message={line.error} />}
      {photo && !reading && !line.error && status === "fix" && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">{t("unread")}</p>
      )}
      <LineNotices reviewed={reviewed} lineName={(id) => t("line", { number: id })} change={change} onOpenCustomer={onOpenCustomer} />

      {photo && (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <div className="space-y-2 lg:sticky lg:top-4">
            <PassportPhoto photo={photo} turn={line.turn} className="h-60 sm:h-80 lg:h-96" />
            {status === "compare" && <p className="text-sm text-gray-700">{t("compare")}</p>}
          </div>
          <fieldset disabled={locked} className="grid min-w-0 gap-4 sm:grid-cols-2">
            {FIELDS.map((field) => (
              <LineField key={field} line={line} field={field} change={change} badge={badge(field)} hint={hint(field)} missing={missing(field)} />
            ))}
          </fieldset>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-gray-100 pt-4">
        {status === "failed" && (
          <Button type="button" variant="outline" onClick={() => batch.again(line)}>
            <RotateCcw aria-hidden /> {t("sendAgain")}
          </Button>
        )}
        {photo && !reading && !locked && (
          <Button type="button" variant="outline" onClick={() => batch.again(line)}>
            <RotateCcw aria-hidden /> {t("readAgain")}
          </Button>
        )}
        {status === "saved" && line.saved && (
          <Button type="button" variant="outline" onClick={() => onOpenCustomer(line.saved!.id)}>
            {all("openCustomer")}
          </Button>
        )}
        {status === "skipped" ? (
          <Button
            type="button"
            variant="outline"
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
              disabled={batch.saving !== null}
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
          <Button type="submit" disabled={status !== "compare" || batch.saving !== null}>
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
