import { useState } from "react";
import type { UseFormReturn } from "react-hook-form";
import { useTranslations } from "use-intl";
import type { Customer } from "@/lib/api/types";
import { asJpegName, resizeImage, uploadFile, type StoredFileSummary } from "@/lib/files";
import type { CustomerFormValues } from "@/lib/forms/customer";

export type CustomerFileKind = "photo" | "passport";

const FIELD = { photo: "photoFileId", passport: "passportFileId" } as const;

/** PDFs go as they are; images up to 1600 px, so the passport text stays readable (and can be read by the API). */
export const uploadPassport = async (file: File) =>
  file.type === "application/pdf"
    ? uploadFile(file, "customer_passport", file.name)
    : uploadFile(await resizeImage(file, 1600, 0.85), "customer_passport", asJpegName(file.name));

/** Visa photos: 800 px is plenty and keeps the file small. */
const uploadPhoto = async (file: File) => uploadFile(await resizeImage(file, 800, 0.85), "customer_photo", asJpegName(file.name));

/**
 * The customer's photo and passport scan, shared by the "attachments" tab and
 * the passport reader. A chosen file is uploaded at once; the form keeps only
 * its id, saved with the customer. "Remove" clears the id (the API deletes
 * the file on save).
 */
export function useCustomerFiles(form: UseFormReturn<CustomerFormValues>, initial: Customer | null) {
  const common = useTranslations("common");
  const [files, setFiles] = useState<Record<CustomerFileKind, StoredFileSummary | null>>({
    photo: initial?.photoFile ?? null,
    passport: initial?.passportFile ?? null,
  });
  const [uploading, setUploading] = useState<CustomerFileKind | null>(null);
  const [error, setError] = useState("");

  const setFile = (kind: CustomerFileKind, file: StoredFileSummary | null) => {
    setFiles((prev) => ({ ...prev, [kind]: file }));
    form.setValue(FIELD[kind], file?.id ?? "", { shouldDirty: true });
  };

  /** The stored file, or null when it was refused (`error` then says why). */
  const upload = async (kind: CustomerFileKind, chosen: File): Promise<StoredFileSummary | null> => {
    setUploading(kind);
    setError("");
    try {
      const file = await (kind === "passport" ? uploadPassport(chosen) : uploadPhoto(chosen));
      setFile(kind, file);
      return file;
    } catch (err) {
      setError(err instanceof Error ? err.message : common("files.uploadFailed"));
      return null;
    } finally {
      setUploading(null);
    }
  };

  return { files, uploading, error, upload, remove: (kind: CustomerFileKind) => setFile(kind, null) };
}

export type CustomerFiles = ReturnType<typeof useCustomerFiles>;
