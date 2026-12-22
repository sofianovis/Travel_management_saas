"use client";

import { useRef, useState } from "react";
import { FileUp, Loader2, LockKeyhole } from "lucide-react";
import { useTranslations } from "use-intl";
import { cn } from "cn";
import { FormAlert } from "@/components/form/FormAlert";
import { Button } from "@/components/ui/button";
import type { FileProblem } from "@/lib/import/open-files";

/** The first step of an import: choose the file (or several photos), or drop it here. */
export function FilePicker({
  label,
  hint,
  privacy,
  accept,
  multiple = false,
  opening,
  problem,
  onFiles,
}: {
  label: string;
  hint: string;
  privacy: string;
  accept: string;
  multiple?: boolean;
  opening: boolean;
  problem: FileProblem | null;
  onFiles: (files: File[]) => void;
}) {
  const t = useTranslations("imports");
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  return (
    <div className="space-y-4 p-5">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const files = [...e.dataTransfer.files];
          if (files.length > 0 && !opening) onFiles(multiple ? files : files.slice(0, 1));
        }}
        className={cn(
          "flex flex-col items-center gap-3 rounded-xl border-2 border-dashed p-8 text-center transition-colors",
          over ? "border-primary bg-primary/5" : "border-gray-300 bg-muted/30",
        )}
      >
        <FileUp className="size-8 text-muted-foreground" aria-hidden />
        <Button type="button" size="lg" disabled={opening} onClick={() => input.current?.click()}>
          {opening && <Loader2 className="animate-spin" aria-hidden />}
          {opening ? t("file.opening") : label}
        </Button>
        <p className="hidden text-sm text-muted-foreground md:block">{t("file.drop")}</p>
        <p className="max-w-xl text-sm text-gray-600">{hint}</p>
        <input
          ref={input}
          type="file"
          accept={accept}
          multiple={multiple}
          className="hidden"
          aria-label={label}
          disabled={opening}
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = ""; // choosing the same file again still fires onChange
            if (files.length > 0) onFiles(files);
          }}
        />
      </div>
      <FormAlert message={problem ? t(`fileErrors.${problem}`) : undefined} />
      <p className="flex items-start gap-2 text-sm text-muted-foreground">
        <LockKeyhole className="mt-0.5 size-4 shrink-0" aria-hidden />
        {privacy}
      </p>
    </div>
  );
}
