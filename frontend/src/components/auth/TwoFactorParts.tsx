"use client";

import { QRCodeSVG } from "qrcode.react";
import { useTranslations } from "use-intl";
import { Check, Copy, Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { TwoFactorSetup } from "@/lib/api/types";

/**
 * Pieces of two-step sign-in shared by the sign-in page (the platform admin
 * sets it up there) and Settings > My account.
 */

/** The key in groups of four, easier to copy by hand; a narrow screen wraps it between groups only. */
const grouped = (secret: string) => secret.match(/.{1,4}/g)?.join(" ") ?? secret;

/** Setting up, first part: the QR code to scan, and the key to type when the camera cannot be used. */
export function QrStep({ setup }: { setup: TwoFactorSetup }) {
  const t = useTranslations("auth.twoFactor");
  return (
    <div className="space-y-3">
      <p className="text-sm">{t("scan")}</p>
      {/* Dark on white whatever the theme: phone cameras need the contrast. */}
      <div className="mx-auto w-fit rounded-xl border bg-white p-3">
        <QRCodeSVG value={setup.uri} size={176} marginSize={0} title={t("qrLabel")} />
      </div>
      <p className="text-xs text-muted-foreground">{t("manual")}</p>
      <p dir="ltr" className="rounded-lg bg-muted px-3 py-2 text-center font-mono text-sm font-bold tracking-wider text-balance select-all">
        {grouped(setup.secret)}
      </p>
      <p className="text-sm">{t("first")}</p>
    </div>
  );
}

/**
 * The ten recovery codes, shown once. Copying or downloading them is offered;
 * the person confirms before going on, as they will not see them again.
 * `help: false` when the caller shows the explanation itself (a dialog's description).
 */
export function RecoveryCodes({ codes, email, onDone, help = true }: { codes: string[]; email: string; onDone: () => void; help?: boolean }) {
  const t = useTranslations("auth.twoFactor");
  const asText = () => [t("fileHeader", { email }), "", ...codes, ""].join("\n");

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(asText());
      toast.success(t("copied"));
    } catch {
      // No clipboard (an older browser, or permission refused): the codes stay on screen.
    }
  };

  const download = () => {
    const url = URL.createObjectURL(new Blob([asText()], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "elnouzalaa-recovery-codes.txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-4">
      {help && <p className="text-sm text-muted-foreground">{t("codesHelp")}</p>}
      <ol dir="ltr" aria-label={t("codesLabel")} className="grid grid-cols-2 gap-2 rounded-xl border bg-muted/50 p-4 font-mono text-sm font-bold">
        {codes.map((code) => (
          <li key={code} className="text-center">
            {code}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap justify-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => void copy()}>
          <Copy aria-hidden /> {t("copy")}
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={download}>
          <Download aria-hidden /> {t("download")}
        </Button>
      </div>
      <Button type="button" className="w-full" onClick={onDone}>
        <Check aria-hidden /> {t("saved")}
      </Button>
    </div>
  );
}
