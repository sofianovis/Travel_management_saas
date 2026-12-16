"use client";

import { useState, type ChangeEvent, type ReactNode } from "react";
import type { UseFormReturn } from "react-hook-form";
import { FileText, Paperclip, Upload, User } from "lucide-react";
import { useTranslations } from "use-intl";
import { SecureImage } from "@/components/SecureImage";
import { Button } from "@/components/ui/button";
import type { Customer } from "@/lib/api/types";
import { asJpegName, isPdf, resizeImage, uploadFile, type StoredFileSummary } from "@/lib/files";
import type { CustomerFormValues } from "@/lib/forms/customer";

type Kind = "photo" | "passport";

/**
 * Personal photo and passport scan. A chosen file is uploaded at once; the
 * form keeps only its id, saved with the customer. "Remove" clears the id
 * (the API deletes the file on save).
 */
export function CustomerFilesPanel({
  form,
  initial,
  onUploadingChange,
}: {
  form: UseFormReturn<CustomerFormValues>;
  initial: Customer | null;
  onUploadingChange: (uploading: boolean) => void;
}) {
  const t = useTranslations("customers.files");
  const common = useTranslations("common");
  const [files, setFiles] = useState<Record<Kind, StoredFileSummary | null>>({
    photo: initial?.photoFile ?? null,
    passport: initial?.passportFile ?? null,
  });
  const [uploading, setUploading] = useState<Kind | null>(null);
  const [error, setError] = useState("");

  const field = (kind: Kind): "photoFileId" | "passportFileId" => (kind === "photo" ? "photoFileId" : "passportFileId");

  const setFile = (kind: Kind, file: StoredFileSummary | null) => {
    setFiles((prev) => ({ ...prev, [kind]: file }));
    form.setValue(field(kind), file?.id ?? "", { shouldDirty: true });
  };

  const upload = async (kind: Kind, run: () => Promise<StoredFileSummary>) => {
    setUploading(kind);
    onUploadingChange(true);
    setError("");
    try {
      setFile(kind, await run());
    } catch (err) {
      setError(err instanceof Error ? err.message : common("files.uploadFailed"));
    } finally {
      setUploading(null);
      onUploadingChange(false);
    }
  };

  const onPassport = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // choosing the same file again still fires onChange
    if (!file) return;
    // PDFs as they are; images up to 1600 px so the passport text stays readable.
    void upload("passport", async () =>
      file.type === "application/pdf"
        ? uploadFile(file, "customer_passport", file.name)
        : uploadFile(await resizeImage(file, 1600, 0.85), "customer_passport", asJpegName(file.name)),
    );
  };

  const onPhoto = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    // Visa photos: 800 px is plenty and keeps the file small.
    void upload("photo", async () => uploadFile(await resizeImage(file, 800, 0.85), "customer_photo", asJpegName(file.name)));
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50 p-4">
        <Paperclip className="mt-1 text-blue-500" size={20} aria-hidden />
        <p className="text-xs text-blue-800">{t("intro")}</p>
      </div>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Slot
          label={t("passport")}
          hint={t("passportHint")}
          accept="image/jpeg,image/png,image/webp,application/pdf"
          busy={uploading === "passport"}
          disabled={uploading !== null}
          onChange={onPassport}
          onRemove={() => setFile("passport", null)}
          file={files.passport}
          preview={(file) =>
            isPdf(file) ? (
              <FileText className="mb-2 text-red-400" size={32} aria-hidden />
            ) : (
              <SecureImage fileId={file.id} alt={t("passportAlt")} className="mb-2 h-16 w-auto rounded border-2 border-green-500 object-contain" />
            )
          }
          emptyIcon={<Upload className="mb-2 text-gray-500" size={32} aria-hidden />}
        />
        <Slot
          label={t("photo")}
          hint={t("photoHint")}
          accept="image/jpeg,image/png,image/webp"
          busy={uploading === "photo"}
          disabled={uploading !== null}
          onChange={onPhoto}
          onRemove={() => setFile("photo", null)}
          file={files.photo}
          preview={(file) => (
            <SecureImage fileId={file.id} alt={t("photoAlt")} className="mb-2 size-16 rounded-full border-2 border-green-500 object-cover" />
          )}
          emptyIcon={<User className="mb-2 text-gray-500" size={32} aria-hidden />}
        />
      </div>
      {error && (
        <p role="alert" className="rounded-lg border border-red-100 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

function Slot({
  label,
  hint,
  accept,
  busy,
  disabled,
  file,
  preview,
  emptyIcon,
  onChange,
  onRemove,
}: {
  label: string;
  hint: string;
  accept: string;
  busy: boolean;
  disabled: boolean;
  file: StoredFileSummary | null;
  preview: (file: StoredFileSummary) => ReactNode;
  emptyIcon: ReactNode;
  onChange: (e: ChangeEvent<HTMLInputElement>) => void;
  onRemove: () => void;
}) {
  const t = useTranslations("customers.files");
  const common = useTranslations("common");
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-gray-200 bg-gray-50 p-6 text-center">
      {busy ? (
        <p className="animate-pulse text-sm font-bold text-gray-500" role="status">
          {common("files.uploading")}
        </p>
      ) : file ? (
        <>
          {preview(file)}
          <p className="text-sm font-bold text-gray-700">{label}</p>
          <p dir="ltr" className="mt-1 max-w-[180px] truncate text-xs text-gray-500">
            {file.originalName}
          </p>
          <Button type="button" variant="link" size="xs" onClick={onRemove} className="mt-1 text-red-600">
            {common("remove")}
          </Button>
        </>
      ) : (
        <>
          {emptyIcon}
          <p className="text-sm font-bold text-gray-700">{label}</p>
          <p className="mt-1 text-xs text-gray-500">{hint}</p>
        </>
      )}
      <label className="mt-3">
        <span className="sr-only">{t("choose", { label })}</span>
        <input
          type="file"
          accept={accept}
          disabled={disabled}
          onChange={onChange}
          className="text-xs file:me-2 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-white"
        />
      </label>
    </div>
  );
}
