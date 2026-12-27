import { useTranslations } from "use-intl";

/** The star beside the name of a field that must be filled in. The field itself says so to screen readers (aria-required). */
export function RequiredMark() {
  return (
    <span aria-hidden title={useTranslations("common.fields")("required")} className="-ms-1 text-destructive">
      *
    </span>
  );
}
