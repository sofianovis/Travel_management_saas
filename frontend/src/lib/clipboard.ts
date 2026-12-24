import { toast } from "sonner";
import { tr } from "@/lib/i18n/browser";

/** Copies a text; says so and resolves to false when the browser refuses (permission, or a page not served over HTTPS). */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    toast.error(tr("common.errors.copyFailed"));
    return false;
  }
}
