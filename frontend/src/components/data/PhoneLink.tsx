import { useTranslations } from "use-intl";
import { telUrl } from "@/lib/format";
import { cn } from "cn";

/** A phone number that calls when pressed. Nothing without one. */
export function PhoneLink({ phone, name, className }: { phone: string | null; name: string; className?: string }) {
  const t = useTranslations("common");
  const url = telUrl(phone);
  if (!phone || !url) return null;
  return (
    <a
      href={url}
      dir="ltr"
      aria-label={t("callLabel", { name, phone })}
      className={cn("block w-fit max-w-full font-mono text-xs text-gray-600 hover:text-blue-700 hover:underline", className)}
    >
      {phone}
    </a>
  );
}
