"use client";

import { useId, useState } from "react";
import { useController, type Control } from "react-hook-form";
import { useTranslations } from "use-intl";
import { ImageIcon, Loader2, Trash2, Upload } from "lucide-react";
import { SecureImage } from "@/components/SecureImage";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/api/client";
import { tr } from "@/lib/i18n/browser";
import { uploadFile } from "@/lib/files";
import type { AgencyFormValues } from "@/lib/forms/settings";

/** The agency's logo. The file is uploaded when chosen; saving the form attaches it. */
export function LogoField({ control }: { control: Control<AgencyFormValues> }) {
  const t = useTranslations("settings.logo");
  const id = useId();
  const { field } = useController({ control, name: "logoFileId" });
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const upload = async (file: File) => {
    setUploading(true);
    setError("");
    try {
      // Uploaded as is: logos often rely on PNG transparency.
      const saved = await uploadFile(file, "agency_logo", file.name);
      field.onChange(saved.id);
    } catch (err) {
      setError(errorMessage(err, tr("settings.logo.failed")));
    }
    setUploading(false);
  };

  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed p-5 text-center">
      <div className="flex h-28 items-center justify-center">
        {uploading ? (
          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden /> {t("uploading")}
          </p>
        ) : field.value ? (
          <SecureImage fileId={field.value} alt={t("alt")} className="max-h-28 min-h-12 min-w-12 object-contain" />
        ) : (
          <ImageIcon className="size-10 text-muted-foreground" aria-hidden />
        )}
      </div>
      <div className="flex items-center gap-2">
        {/* Keyboard users focus the hidden input; its label is the visible button. */}
        <input
          id={id}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          disabled={uploading}
          className="peer sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = ""; // the same file can be chosen again after an error
            if (file) void upload(file);
          }}
        />
        <Button asChild variant="outline" size="sm" className="cursor-pointer peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50">
          <label htmlFor={id}>
            <Upload aria-hidden /> {field.value ? t("change") : t("upload")}
          </label>
        </Button>
        {field.value && !uploading && (
          <Button type="button" variant="ghost" size="sm" onClick={() => field.onChange("")}>
            <Trash2 aria-hidden /> {t("remove")}
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">{t("help")}</p>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
