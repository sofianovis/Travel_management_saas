"use client";

import { useState } from "react";
import { useTranslations } from "use-intl";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { QueryKey } from "@tanstack/react-query";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { ReadFailed } from "@/components/data/ReadFailed";
import { Section } from "@/components/data/Section";
import { TextField } from "@/components/form/TextField";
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
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api/client";
import { useApiAction } from "@/lib/api/queries";
import type { LookupSchema } from "@/lib/forms/lookups";

export interface LookupEntry {
  id: string;
  name: string;
  /** The airline's or airport's code, or the hotel's city. */
  detail: string | null;
}

interface LookupPanelProps {
  title: string;
  /** e.g. "Add a hotel" */
  addLabel: string;
  endpoint: string;
  queryKey: QueryKey;
  schema: LookupSchema;
  /** What the API calls the second field, and how it is shown. */
  detail: { field: "code" | "city"; label: string; help?: string };
  entries?: LookupEntry[];
  isError: boolean;
}

/** One reference list: a form to add an entry beside the list, with a confirmed delete. */
export function LookupPanel({ title, addLabel, endpoint, queryKey, schema, detail, entries, isError }: LookupPanelProps) {
  const t = useTranslations("platform.lookups");
  const common = useTranslations("common");
  const run = useApiAction();
  const [deleting, setDeleting] = useState<LookupEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const { control, handleSubmit, formState, reset, setFocus } = useForm({ resolver: zodResolver(schema), defaultValues: { name: "", detail: "" } });

  const add = handleSubmit(async (values) => {
    const body = { name: values.name, [detail.field]: values.detail };
    const result = await run(() => api.post(endpoint, body), { success: t("added", { name: values.name }), invalidate: [queryKey] });
    if (!result.ok) return;
    // Entries are often added one after the other. (Focus first: reset forgets the fields until the next render.)
    setFocus("name");
    reset();
  });

  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    await run(() => api.del(`${endpoint}/${deleting.id}`), { success: t("deleted", { name: deleting.name }), invalidate: [queryKey] });
    setBusy(false);
    setDeleting(null);
  };

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
      <Section title={addLabel}>
        <form onSubmit={add} noValidate className="space-y-4 p-5">
          <TextField control={control} name="name" required label={t("name")} autoComplete="off" />
          <TextField
            control={control}
            name="detail"
            required
            label={detail.label}
            description={detail.help}
            dir={detail.field === "code" ? "ltr" : undefined}
            autoComplete="off"
          />
          <Button type="submit" className="w-full" disabled={formState.isSubmitting}>
            {formState.isSubmitting ? <Loader2 className="animate-spin" aria-hidden /> : <Plus aria-hidden />} {t("add")}
          </Button>
        </form>
      </Section>

      <div className="lg:col-span-2">
        <Section title={title}>
          {!entries ? (
            <div className="p-5">{isError ? <ReadFailed>{t("failed")}</ReadFailed> : <Skeleton className="h-40 w-full" />}</div>
          ) : entries.length === 0 ? (
            <p className="p-10 text-center text-sm text-muted-foreground">{t("empty")}</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {entries.map((entry) => (
                <li key={entry.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                  <span className="min-w-0 flex-1 font-bold text-gray-900">{entry.name}</span>
                  <bdi className="text-gray-600">{entry.detail ?? "—"}</bdi>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={t("deleteName", { name: entry.name })}
                    title={common("delete")}
                    onClick={() => setDeleting(entry)}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("deleteTitle", { name: deleting?.name ?? "" })}</AlertDialogTitle>
            <AlertDialogDescription>{t("deleteText")}</AlertDialogDescription>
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
    </div>
  );
}
