import { useState } from "react";
import type { UseFormReturn } from "react-hook-form";
import { useTranslations } from "use-intl";
import type { Customer } from "@/lib/api/types";
import { asJpegName, resizeImage, uploadFile, type StoredFileSummary } from "@/lib/files";
import type { CustomerFormValues } from "@/lib/forms/customer";

export type CustomerFileKind = "photo" | "passport" | "vaccine";

const FIELD = { photo: "photoFileId", passport: "passportFileId", vaccine: "meningitisFileId" } as const;

/** PDFs go as they are; images up to 1600 px, so the text stays readable (a passport is also read by the API). */
const uploadScan = async (file: File, purpose: "customer_passport" | "customer_vaccine") =>
  file.type === "application/pdf"
    ? uploadFile(file, purpose, file.name)
    : uploadFile(await resizeImage(file, 1600, 0.85), purpose, asJpegName(file.name));

export const uploadPassport = (file: File) => uploadScan(file, "customer_passport");

/** Visa photos: 800 px is plenty and keeps the file small. */
const uploadPhoto = async (file: File) => uploadFile(await resizeImage(file, 800, 0.85), "customer_photo", asJpegName(file.name));

const UPLOAD: Record<CustomerFileKind, (file: File) => Promise<StoredFileSummary>> = {
  photo: uploadPhoto,
  passport: uploadPassport,
  vaccine: (file) => uploadScan(file, "customer_vaccine"),
};

/**
 * The customer's photo, passport scan and vaccination certificate, shared by
 * the "attachments" tab and the passport reader. A chosen file is uploaded at once; the form keeps only
 * its id, saved with the customer. "Remove" clears the id (the API deletes
 * the file on save).
 */
export function useCustomerFiles(form: UseFormReturn<CustomerFormValues>, initial: Customer | null) {
  const common = useTranslations("common");
  const [files, setFiles] = useState<Record<CustomerFileKind, StoredFileSummary | null>>({
    photo: initial?.photoFile ?? null,
    passport: initial?.passportFile ?? null,
    vaccine: initial?.meningitisFile ?? null,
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
      const file = await UPLOAD[kind](chosen);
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
