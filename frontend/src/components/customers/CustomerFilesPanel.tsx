"use client";

import type { ChangeEvent, ReactNode } from "react";
import { FileText, Paperclip, Syringe, Upload, User } from "lucide-react";
import { useTranslations } from "use-intl";
import { SecureImage } from "@/components/SecureImage";
import { Button } from "@/components/ui/button";
import { isPdf, type StoredFileSummary } from "@/lib/files";
import type { CustomerFileKind, CustomerFiles } from "./use-customer-files";

/** Passport scan, personal photo and vaccination certificate: the "attachments" tab of the customer form. */
export function CustomerFilesPanel({ files: { files, uploading, error, upload, remove } }: { files: CustomerFiles }) {
  const t = useTranslations("customers.files");

  const onChoose = (kind: CustomerFileKind) => (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // choosing the same file again still fires onChange
    if (file) void upload(kind, file);
  };

  const preview = (file: StoredFileSummary, alt: string) =>
    isPdf(file) ? (
      <FileText className="mb-2 text-gray-500" size={32} aria-hidden />
    ) : (
      <SecureImage fileId={file.id} alt={alt} className="mb-2 h-16 w-auto rounded border-2 border-green-500 object-contain" />
    );

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50 p-4">
        <Paperclip className="mt-1 text-blue-500" size={20} aria-hidden />
        <p className="text-xs text-blue-800">{t("intro")}</p>
      </div>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <Slot
          label={t("passport")}
          hint={t("passportHint")}
          accept="image/jpeg,image/png,image/webp,application/pdf"
          busy={uploading === "passport"}
          disabled={uploading !== null}
          onChange={onChoose("passport")}
          onRemove={() => remove("passport")}
          file={files.passport}
          preview={(file) => preview(file, t("passportAlt"))}
          emptyIcon={<Upload className="mb-2 text-gray-500" size={32} aria-hidden />}
        />
        <Slot
          label={t("photo")}
          hint={t("photoHint")}
          accept="image/jpeg,image/png,image/webp"
          busy={uploading === "photo"}
          disabled={uploading !== null}
          onChange={onChoose("photo")}
          onRemove={() => remove("photo")}
          file={files.photo}
          preview={(file) => (
            <SecureImage fileId={file.id} alt={t("photoAlt")} className="mb-2 size-16 rounded-full border-2 border-green-500 object-cover" />
          )}
          emptyIcon={<User className="mb-2 text-gray-500" size={32} aria-hidden />}
        />
        <Slot
          label={t("vaccine")}
          hint={t("passportHint")}
          accept="image/jpeg,image/png,image/webp,application/pdf"
          busy={uploading === "vaccine"}
          disabled={uploading !== null}
          onChange={onChoose("vaccine")}
          onRemove={() => remove("vaccine")}
          file={files.vaccine}
          preview={(file) => preview(file, t("vaccineAlt"))}
          emptyIcon={<Syringe className="mb-2 text-gray-500" size={32} aria-hidden />}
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
          className="text-xs file:me-2 file:rounded-md file:border-0 file:bg-gray-100 file:px-3 file:py-1.5 file:text-gray-800"
        />
      </label>
    </div>
  );
}
