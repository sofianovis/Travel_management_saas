import { useState } from "react";
import { useTranslations } from "use-intl";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export interface Confirmation {
  title: string;
  body: string;
  /** On the button. */
  action: string;
  run: () => Promise<boolean>;
}

/** Before an arrangement someone made is lost. */
export function ConfirmDialog({ asked, onClose }: { asked: Confirmation | null; onClose: () => void }) {
  const common = useTranslations("common");
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    if (!asked) return;
    setBusy(true);
    await asked.run();
    setBusy(false);
    onClose();
  };

  return (
    <AlertDialog open={asked !== null} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{asked?.title}</AlertDialogTitle>
          <AlertDialogDescription>{asked?.body}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{common("back")}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={busy}
            onClick={(e) => {
              // Keep the dialog open until the API answers.
              e.preventDefault();
              void confirm();
            }}
          >
            {asked?.action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
