"use client";

import { useId, useState, type ChangeEvent } from "react";
import { Paperclip } from "lucide-react";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { MAX_FILE_BYTES, asJpegName, openFile, resizeImage, uploadFile, type StoredFileSummary } from "@/lib/files";

/**
 * The booking's ticket, voucher or receipt. A chosen file is uploaded at
 * once; the form keeps only its id, saved with the booking.
 */
export function BookingAttachment({
  initial,
  onChange,
  onUploadingChange,
}: {
  initial: StoredFileSummary | null;
  /** The new file's id, or "" when removed (the API deletes the file on save). */
  onChange: (fileId: string) => void;
  onUploadingChange: (uploading: boolean) => void;
}) {
  const t = useTranslations();
  const id = useId();
  const [file, setFile] = useState(initial);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const set = (next: StoredFileSummary | null) => {
    setFile(next);
    onChange(next?.id ?? "");
  };

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const chosen = e.target.files?.[0];
    e.target.value = ""; // choosing the same file again still fires onChange
    if (!chosen) return;
    setUploading(true);
    onUploadingChange(true);
    setError("");
    try {
      // PDFs and small images as they are; very large photos are shrunk to fit the limit.
      const tooBigImage = chosen.type.startsWith("image/") && chosen.size > MAX_FILE_BYTES;
      set(
        tooBigImage
          ? await uploadFile(await resizeImage(chosen, 2000, 0.85), "booking_attachment", asJpegName(chosen.name))
          : await uploadFile(chosen, "booking_attachment", chosen.name),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : t("common.files.uploadFailed"));
    } finally {
      setUploading(false);
      onUploadingChange(false);
    }
  };

  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>{t("bookings.form.attachment")}</FieldLabel>
      {file ? (
        <div className="flex h-10 items-center justify-between gap-2 rounded-lg border bg-card ps-3 pe-1 text-sm">
          <button type="button" onClick={() => void openFile(file)} className="flex min-w-0 items-center gap-2 hover:text-primary">
            <Paperclip aria-hidden className="size-4 shrink-0" />
            <span className="truncate" dir="auto">
              {file.originalName}
            </span>
          </button>
          <Button type="button" variant="ghost" size="sm" onClick={() => set(null)} className="text-red-600 hover:text-red-700">
            {t("common.remove")}
          </Button>
        </div>
      ) : (
        <input
          id={id}
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          disabled={uploading}
          onChange={(e) => void onFile(e)}
          className="h-10 w-full rounded-lg border bg-card p-1 text-sm text-muted-foreground file:me-3 file:h-full file:rounded-md file:border-0 file:bg-primary/10 file:px-3 file:font-semibold file:text-primary disabled:opacity-50"
        />
      )}
      <FieldDescription role={uploading ? "status" : undefined}>
        {uploading ? t("common.files.uploading") : t("bookings.form.attachmentHelp")}
      </FieldDescription>
      <FieldError errors={[error ? { message: error } : undefined]} />
    </Field>
  );
}
