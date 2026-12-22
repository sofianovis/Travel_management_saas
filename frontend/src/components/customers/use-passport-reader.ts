import { useState } from "react";
import type { UseFormReturn } from "react-hook-form";
import { useTranslations } from "use-intl";
import { api, errorMessage } from "@/lib/api/client";
import type { PassportField, PhotoReading } from "@/lib/api/types";
import type { CustomerFormValues } from "@/lib/forms/customer";
import { applyReading, PASSPORT_FIELDS, trustedValues, type PassportValues } from "@/lib/forms/passport";
import type { CustomerFiles } from "./use-customer-files";

type Result = PhotoReading & {
  /** The photo this comes from: once it is removed or replaced, the result is out of date. */
  fileId: string;
};

/**
 * Reads the passport photo attached to a customer and writes what it is sure
 * enough of in the form (lib/forms/passport.ts says what). Nothing is saved
 * before staff save the customer. `starting`: the values the form opened with.
 */
export function usePassportReader(form: UseFormReturn<CustomerFormValues>, files: CustomerFiles, starting: PassportValues, isNew: boolean) {
  const t = useTranslations("customers.reader");
  const labels = useTranslations("labels");
  const [reading, setReading] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  /** What the last photo wrote, taken back when another one is read. */
  const [written, setWritten] = useState<Partial<PassportValues>>({});

  const setFields = (values: Partial<PassportValues>) => {
    for (const [field, value] of Object.entries(values) as [PassportField, string][]) {
      // The sex comes from a closed list on both sides; the form's own rules check the rest.
      form.setValue(field, value as CustomerFormValues[typeof field], { shouldDirty: true, shouldValidate: true });
    }
  };

  /** One value of the passport, chosen by staff instead of what the form had. */
  const replace = (field: PassportField, value: string) => {
    setFields({ [field]: value });
    setWritten((prev) => ({ ...prev, [field]: value }));
  };

  const read = async (fileId: string) => {
    setReading(true);
    setError("");
    let answer: PhotoReading | null = null;
    let failure = "";
    try {
      answer = await api.post<PhotoReading>("/passports/read", { fileId }, { fallback: t("failed") });
    } catch (err) {
      failure = errorMessage(err, t("failed"));
    }
    setReading(false);
    // The scan was removed or replaced meanwhile ("attachments" tab): this answer is about another photo.
    if (form.getValues("passportFileId") !== fileId) return;
    setResult(answer && { fileId, ...answer });
    setError(failure);
    // Also when nothing was read: the values of the photo before must not stay beside this one.
    const current = Object.fromEntries(PASSPORT_FIELDS.map((field) => [field, form.getValues(field)])) as PassportValues;
    const trusted = answer?.reading ? trustedValues(answer.reading, labels("nationality.algerian")) : {};
    const next = applyReading(trusted, { current, starting, isNew, written });
    setFields(next.changes);
    setWritten(next.written);
  };

  /** Uploads a photo as the customer's passport scan, then reads it. */
  const readPhoto = async (photo: File) => {
    setResult(null);
    setError("");
    const file = await files.upload("passport", photo);
    if (file) await read(file.id);
  };

  return {
    reading,
    error,
    result: result && result.fileId === files.files.passport?.id ? result : null,
    read,
    readPhoto,
    replace,
    hide: () => setResult(null),
  };
}

export type PassportReaderState = ReturnType<typeof usePassportReader>;
