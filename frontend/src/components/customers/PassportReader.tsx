"use client";

import { useRef, type ReactNode } from "react";
import { useWatch, type Control } from "react-hook-form";
import { BadgeCheck, Eye, Loader2, PencilLine, ScanLine, TriangleAlert, X } from "lucide-react";
import { useTranslations } from "use-intl";
import { cn } from "cn";
import { SecureImage } from "@/components/SecureImage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { PassportField, PassportReading, PassportTrust } from "@/lib/api/types";
import { isPdf, openFile, type StoredFileSummary } from "@/lib/files";
import { businessToday } from "@/lib/format";
import type { CustomerFormValues } from "@/lib/forms/customer";
import { PASSPORT_FIELDS, sameValue, trustedValues } from "@/lib/forms/passport";
import { isAlgerian } from "@/lib/nationality";
import type { CustomerFiles } from "./use-customer-files";
import type { PassportReaderState } from "./use-passport-reader";

/** The form's own label of each field. */
const LABEL = {
  passport: "passport",
  passportExpiry: "passportExpiry",
  dateOfBirth: "birthDate",
  lastNameLatin: "lastNameLatin",
  firstNameLatin: "firstNameLatin",
  gender: "gender",
  nationality: "nationality",
} as const satisfies Record<PassportField, string>;

const TRUST = {
  verified: { icon: BadgeCheck, className: "bg-green-100 text-green-800" },
  compare: { icon: Eye, className: "bg-blue-100 text-blue-800" },
  doubtful: { icon: PencilLine, className: "bg-amber-100 text-amber-900" },
} as const satisfies Record<PassportTrust, unknown>;

/** Degrees clockwise -> classes that turn the photo inside its box. */
const UPRIGHT: Record<number, string> = {
  0: "size-full",
  90: "h-[100cqw] w-[100cqh] rotate-90",
  180: "size-full rotate-180",
  270: "h-[100cqw] w-[100cqh] -rotate-90",
};

/**
 * "Read the passport", at the top of the customer form (phase 2, piece 1): a
 * photo fills the fields, and what was read stays beside it for staff to
 * compare before saving. `children`: shown with the result (the warning that
 * the passport is already another customer's).
 */
export function PassportReader({
  control,
  files,
  reader,
  children,
}: {
  control: Control<CustomerFormValues>;
  files: CustomerFiles;
  reader: PassportReaderState;
  children?: ReactNode;
}) {
  const t = useTranslations("customers.reader");
  const input = useRef<HTMLInputElement>(null);
  const attached = files.files.passport;
  const { result } = reader;
  const busy = files.uploading === "passport" ? t("uploading") : reader.reading ? t("reading") : null;
  const error = reader.error || files.error;

  return (
    <section aria-label={t("title")} className="mb-6 rounded-xl border border-blue-200 bg-blue-50/60 p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <ScanLine className="mt-0.5 size-5 shrink-0 text-blue-600" aria-hidden />
          <div>
            <h3 className="text-sm font-bold text-gray-900">{t("title")}</h3>
            <p className="mt-0.5 text-xs text-gray-600">{t("hint")}</p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {attached && !isPdf(attached) && !result && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="bg-white"
              disabled={busy !== null}
              onClick={() => void reader.read(attached.id)}
            >
              {t("attached")}
            </Button>
          )}
          <Button type="button" size="sm" disabled={busy !== null || files.uploading !== null} onClick={() => input.current?.click()}>
            {busy !== null && <Loader2 className="animate-spin" aria-hidden />}
            {busy ?? (result ? t("another") : t("choose"))}
          </Button>
          {/* On a phone this offers the camera as well as the gallery. */}
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            aria-label={t("choose")}
            disabled={busy !== null || files.uploading !== null}
            onChange={(e) => {
              const photo = e.target.files?.[0];
              e.target.value = ""; // choosing the same file again still fires onChange
              if (photo) void reader.readPhoto(photo);
            }}
          />
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}
      {/* Always in the page, so screen readers announce each step; the values themselves are read at leisure below. */}
      <div role="status" aria-live="polite">
        <span className="sr-only">{busy ?? (result?.reading ? t("done") : "")}</span>
        {result && !result.reading && (
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <p>
              <span className="font-bold">{t("nothing")}</span> {t("advice")}
            </p>
          </div>
        )}
      </div>
      {result?.reading && attached && (
        <Result control={control} photo={attached} reading={result.reading} turn={result.turn} reader={reader}>
          {children}
        </Result>
      )}
    </section>
  );
}

function Result({
  control,
  photo,
  reading,
  turn,
  reader,
  children,
}: {
  control: Control<CustomerFormValues>;
  photo: StoredFileSummary;
  reading: PassportReading;
  turn: number;
  reader: PassportReaderState;
  children?: ReactNode;
}) {
  const t = useTranslations("customers.reader");
  const form = useTranslations("customers.form");
  const labels = useTranslations("labels");
  const current = useWatch({ control, name: PASSPORT_FIELDS });
  const read = trustedValues(reading, labels("nationality.algerian"));
  const expiry = read.passportExpiry;

  const show = (field: PassportField, value: string) =>
    field === "gender" && (value === "male" || value === "female") ? labels(`gender.${value}`) : value;
  /** Numbers, dates and Latin names keep their direction inside an Arabic line. */
  const v = (chunks: ReactNode) => <bdi className="font-bold">{chunks}</bdi>;

  return (
    <div className="mt-4 border-t border-blue-200 pt-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-bold text-gray-900">{t("done")}</p>
        <Button type="button" variant="ghost" size="icon-sm" aria-label={t("hide")} onClick={reader.hide}>
          <X aria-hidden />
        </Button>
      </div>
      {/* First of all: this passport may already be another customer's. */}
      {children}
      {expiry !== undefined && expiry < businessToday() && (
        <p className="mt-2 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-700">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{t.rich("expired", { date: expiry, v })}</span>
        </p>
      )}
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <div>
          {/* Upright, so that the names can be compared. On its side, the picture takes the box's height as its width. */}
          <div className="flex h-56 items-center justify-center overflow-hidden rounded-lg border border-gray-200 bg-white [container-type:size] md:h-72">
            <SecureImage fileId={photo.id} alt={t("photo")} className={cn("shrink-0 object-contain", UPRIGHT[turn] ?? UPRIGHT[0])} />
          </div>
          <Button type="button" variant="link" size="xs" className="mt-1" onClick={() => void openFile(photo)}>
            {t("open")}
          </Button>
        </div>
        <dl className="divide-y divide-gray-200 rounded-lg border border-gray-200 bg-white text-sm">
          {PASSPORT_FIELDS.map((field, i) => {
            const { value, trust } = reading[field];
            const trusted = read[field];
            const { icon: Icon, className } = TRUST[trust];
            // "Algerian" may have been saved in the other language.
            const same =
              trusted !== undefined && (sameValue(trusted, current[i]) || (field === "nationality" && isAlgerian(trusted) && isAlgerian(current[i])));
            const differs = trusted !== undefined && !same;
            return (
              <div key={field} className="flex items-start justify-between gap-3 px-3 py-2">
                <div className="min-w-0">
                  <dt className="text-xs text-gray-600">{form(LABEL[field])}</dt>
                  <dd className="break-words">
                    {trusted !== undefined ? (
                      <bdi className="font-bold text-gray-900">{show(field, trusted)}</bdi>
                    ) : (
                      <span className="text-amber-900">{value === null ? t("unread") : t.rich("unsure", { value: show(field, value), v })}</span>
                    )}
                    {differs && (
                      <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-600">
                        <span>{current[i] ? t.rich("current", { value: show(field, current[i]), v }) : t("empty")}</span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          aria-label={t("replaceField", { field: form(LABEL[field]) })}
                          onClick={() => reader.replace(field, trusted)}
                        >
                          {t("replace")}
                        </Button>
                      </span>
                    )}
                  </dd>
                </div>
                <Badge className={className}>
                  <Icon aria-hidden /> {t(`trust.${trust}`)}
                </Badge>
              </div>
            );
          })}
        </dl>
      </div>
      <p className="mt-3 text-xs text-gray-600">{t("legend")}</p>
      <p className="mt-1 text-xs text-gray-600">{t("missing")}</p>
    </div>
  );
}
