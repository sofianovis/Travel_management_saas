"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { newId } from "@/lib/uuid";

/**
 * Reads a record again when its edit window opens: the list behind may be
 * minutes old. The form starts once, from that copy, and is never changed
 * under the person typing (docs/SAVING.md).
 */
export function Latest<T>({ title, read, children }: { title: string; read: () => Promise<T>; children: (record: T) => ReactNode }) {
  const t = useTranslations("common");
  const [opening] = useState(newId);
  const { data, isError, isFetching, refetch } = useQuery({
    queryKey: ["latest", opening],
    queryFn: read,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnReconnect: false,
  });
  const ready = data !== undefined;
  useEffect(() => {
    if (ready) focusFirstField();
  }, [ready]);
  if (ready) return children(data);
  return (
    <div className="space-y-4 p-6">
      <DialogTitle>{title}</DialogTitle>
      {isError && !isFetching ? (
        <>
          <DialogDescription role="alert">{t("saving.loadFailed")}</DialogDescription>
          <Button type="button" variant="outline" onClick={() => void refetch()}>
            {t("saving.again")}
          </Button>
        </>
      ) : (
        <>
          <DialogDescription role="status">{t("saving.loading")}</DialogDescription>
          <Skeleton className="h-40 w-full" />
        </>
      )}
    </div>
  );
}

/** The window opened with the focus on its close button, the only one it had: moved where it would have been with the form there. */
export function focusFirstField() {
  const dialog = document.activeElement?.closest('[role="dialog"]');
  if (!dialog || (document.activeElement !== dialog && !document.activeElement?.matches('[data-slot="dialog-close"]'))) return;
  const controls = [...dialog.querySelectorAll<HTMLElement>("input, button, textarea, select")];
  const first = controls.find((control) => control.tabIndex >= 0 && !control.matches(":disabled") && control.getClientRects().length > 0);
  (dialog.querySelector<HTMLElement>("[data-autofocus]") ?? first)?.focus();
}
