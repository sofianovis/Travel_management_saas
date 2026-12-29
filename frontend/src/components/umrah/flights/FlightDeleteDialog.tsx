"use client";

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
import { api } from "@/lib/api/client";
import { queryKeys, useApiAction } from "@/lib/api/queries";
import type { UmrahFlight } from "@/lib/api/types";
import { useFlightText } from "@/lib/i18n/use-flight-text";

/** Confirms deleting a flight no programme travels on; the API refuses the others. */
export function FlightDeleteDialog({ flight, onClose }: { flight: UmrahFlight | null; onClose: () => void }) {
  const t = useTranslations("umrahFlights.delete");
  const common = useTranslations("common");
  const text = useFlightText();
  const run = useApiAction();
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    if (!flight) return;
    setBusy(true);
    await run(() => api.del(`/umrah/flights/${flight.id}`), { success: t("done"), invalidate: [queryKeys.umrah] });
    setBusy(false);
    onClose();
  };

  return (
    <AlertDialog open={flight !== null} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("title", { name: flight ? text.name(flight) : "" })}</AlertDialogTitle>
          <AlertDialogDescription>{t("body")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{common("back")}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={busy}
            onClick={(e) => {
              // Keep the dialog open until the API answers.
              e.preventDefault();
              void remove();
            }}
          >
            {common("delete")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
