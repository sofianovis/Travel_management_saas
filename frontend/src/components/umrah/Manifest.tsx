"use client";

import { CardCell, CardRow, CardTable, CardTableBody, CardTableHeader, CardTableStatus } from "@/components/data/CardTable";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { FileText, Search } from "lucide-react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TableHead } from "@/components/ui/table";
import { api } from "@/lib/api/client";
import { queryKeys, umrahPackageKey, useAgencySettings, useApiAction } from "@/lib/api/queries";
import type { Pilgrim, UmrahPackageDetail, VisaStatus } from "@/lib/api/types";
import { PILGRIM_KINDS, ROOM_TYPES, VISA_STATUSES } from "@/lib/api/values";
import { amountText } from "@/lib/forms/fields";
import { tr } from "@/lib/i18n/browser";
import { useMoney } from "@/lib/i18n/use-money";
import { useOptions } from "@/lib/i18n/use-options";
import { usePaperText } from "@/lib/i18n/use-paper-text";
import { useStoredLabels } from "@/lib/i18n/use-stored-labels";
import { isComplete, type DocumentCheck } from "@/lib/umrah/documents";
import { mahramStatus, needsMahram } from "@/lib/umrah/mahram";
import { paperWarnings } from "@/lib/umrah/papers";
import { packagePrice, takesBed } from "@/lib/umrah/travellers";
import { cn } from "cn";
import { MahramDialog, MahramLine, type MahramChoice } from "./Mahram";
import { DocumentsLine, PilgrimFileDialog, type PaperTicks } from "./PilgrimFile";
import { UMRAH_KEYS, VISA_STATUS_STYLE } from "./umrah-utils";

type PilgrimChange = Partial<Pick<Pilgrim, "visaStatus" | "visaNumber" | "kind" | "roomType" | "roomNumber" | "busNumber" | "price">> &
  PaperTicks & {
    mahram?: MahramChoice;
  };

/** Only the pilgrims whose file is complete, or not. */
export type FilesFilter = "complete" | "incomplete";
const FILES_STYLE: Record<FilesFilter, string> = {
  complete: "border-green-200 bg-green-50 text-green-700",
  incomplete: "border-orange-200 bg-orange-50 text-orange-700",
};

/** Checked only while someone is typing, so always in the browser. */
const priceRule = amountText(() => tr("umrah.rules.price"));

/**
 * The travellers with their kind, mahram, visa, room, bus and price, edited in place. Each
 * field is saved when left (or on Enter); a refused value goes back to the
 * stored one, with the API's reason in a toast.
 */
export function Manifest({
  pkg,
  files,
  shownFiles,
  onShowFiles,
  onContract,
}: {
  pkg: UmrahPackageDetail;
  /** The documents of each pilgrim (packageFiles); empty when the agency asks for none. */
  files: ReadonlyMap<string, DocumentCheck[]>;
  shownFiles: FilesFilter | null;
  onShowFiles: (filter: FilesFilter | null) => void;
  onContract: (pilgrim: Pilgrim) => void;
}) {
  const t = useTranslations("umrah.manifest");
  const labels = useTranslations("labels");
  const options = useOptions();
  const stored = useStoredLabels();
  const client = useQueryClient();
  const run = useApiAction();
  const money = useMoney();
  const [query, setQuery] = useState("");
  const [visa, setVisa] = useState<VisaStatus | null>(null);
  const [withoutMahram, setWithoutMahram] = useState(false);
  const [choosingFor, setChoosingFor] = useState<Pilgrim | null>(null);
  const [fileOf, setFileOf] = useState<string | null>(null);
  const rule = useAgencySettings().data?.mahramRule;
  const statusOf = (pilgrim: Pilgrim) => mahramStatus(pilgrim, pkg, rule);

  /** Another kind or room keeps the price agreed: staff are told the programme's, and can take it. */
  const offerPrice = (pilgrim: Pilgrim) => {
    const listed = packagePrice(pkg, pilgrim);
    if (listed === pilgrim.price) return;
    toast.info(t("priceKept", { name: pilgrim.name, price: money(pilgrim.price) }), {
      description: listed === null ? t("priceNone") : t("priceListed", { price: money(listed) }),
      duration: 15_000,
      action: listed === null ? undefined : { label: t("useListed"), onClick: () => void save(pilgrim, { price: listed }) },
    });
  };

  /** The paper signed says something else now: staff decide whether it has to be signed again. */
  const askNewContract = (pilgrim: Pilgrim) => {
    if (!files.get(pilgrim.id)?.some(({ document, state }) => document === "contract" && state === "ready")) return;
    toast.warning(t("contractChanged", { name: pilgrim.name }), {
      // Once per pilgrim: a new room is often followed by its new price.
      id: `contract-${pilgrim.id}`,
      duration: 15_000,
      action: { label: t("signAgain"), onClick: () => void save(pilgrim, { contractSigned: false }) },
    });
  };

  const save = async (pilgrim: Pilgrim, change: PilgrimChange): Promise<boolean> => {
    // A price moves the booking's balance and the activity log, a kind the seats taken; the rest only touches this list and customers' trips.
    const keys = "price" in change || "kind" in change ? UMRAH_KEYS : [[...queryKeys.customers, "detail"]];
    const result = await run(() => api.patch<Pilgrim>(`/umrah/pilgrims/${pilgrim.id}`, change), { invalidate: keys });
    if (result.ok) {
      client.setQueryData<UmrahPackageDetail>(
        umrahPackageKey(pkg.id),
        (old) => old && { ...old, pilgrims: old.pilgrims.map((p) => (p.id === pilgrim.id ? result.data : p)) },
      );
      if ("kind" in change || "roomType" in change) offerPrice(result.data);
      if ("kind" in change || "roomType" in change || "price" in change) askNewContract(result.data);
    }
    return result.ok;
  };

  const term = query.trim().toLowerCase();
  const alone = pkg.pilgrims.filter((p) => needsMahram(statusOf(p))).length;
  const fileState = (p: Pilgrim): FilesFilter => (isComplete(files.get(p.id) ?? []) ? "complete" : "incomplete");
  const shown = pkg.pilgrims.filter(
    (p) =>
      (!shownFiles || files.size === 0 || fileState(p) === shownFiles) &&
      (!visa || p.visaStatus === visa) &&
      (!withoutMahram || needsMahram(statusOf(p))) &&
      [p.name, p.nameLatin, p.passport].some((value) => value?.toLowerCase().includes(term)),
  );

  if (pkg.pilgrims.length === 0) return <p className="py-16 text-center text-sm text-muted-foreground">{t("empty")}</p>;

  return (
    <div>
      <div className="flex flex-col gap-3 border-b p-4 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("filter")}>
          {VISA_STATUSES.map((status) => {
            const count = pkg.pilgrims.filter((p) => p.visaStatus === status).length;
            if (count === 0 && visa !== status) return null;
            return (
              <button
                key={status}
                type="button"
                aria-pressed={visa === status}
                onClick={() => setVisa(visa === status ? null : status)}
                className={cn("rounded-full border px-3 py-1 text-xs font-bold", VISA_STATUS_STYLE[status], visa === status && "ring-2 ring-ring")}
              >
                {t("count", { status: labels(`visaStatus.${status}`), count })}
              </button>
            );
          })}
          {(alone > 0 || withoutMahram) && (
            <button
              type="button"
              aria-pressed={withoutMahram}
              onClick={() => setWithoutMahram(!withoutMahram)}
              className={cn(
                "rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-bold text-orange-700",
                withoutMahram && "ring-2 ring-ring",
              )}
            >
              {t("withoutMahram", { count: alone })}
            </button>
          )}
          {files.size > 0 &&
            (["complete", "incomplete"] as const).map((state) => {
              const count = pkg.pilgrims.filter((p) => fileState(p) === state).length;
              if (count === 0 && shownFiles !== state) return null;
              return (
                <button
                  key={state}
                  type="button"
                  aria-pressed={shownFiles === state}
                  onClick={() => onShowFiles(shownFiles === state ? null : state)}
                  className={cn("rounded-full border px-3 py-1 text-xs font-bold", FILES_STYLE[state], shownFiles === state && "ring-2 ring-ring")}
                >
                  {t(`files.${state}`, { count })}
                </button>
              );
            })}
        </div>
        <div className="relative w-full md:w-72">
          <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("searchHint")}
            aria-label={t("search")}
            className="ps-9"
          />
        </div>
      </div>

      <CardTable>
        <CardTableHeader>
          <TableHead className="ps-6">{t("pilgrim")}</TableHead>
          <TableHead>{t("passport")}</TableHead>
          <TableHead>{t("visa")}</TableHead>
          <TableHead>{t("room")}</TableHead>
          <TableHead>{t("bus")}</TableHead>
          <TableHead>{t("price")}</TableHead>
          <TableHead className="text-center">{t("contract")}</TableHead>
        </CardTableHeader>
        <CardTableBody>
          {shown.length === 0 && <CardTableStatus loading={false} columns={7} empty={t("noMatch")} />}
          {shown.map((p) => (
            <CardRow key={p.id}>
              <CardCell layout="title" className="ps-6">
                <p className="font-bold text-gray-900">{p.name}</p>
                <p className="text-xs text-gray-500">{[stored.nationality(p.nationality), p.dateOfBirth].filter(Boolean).join(" · ")}</p>
                <Choice
                  label={t("kindOf", { name: p.name })}
                  value={p.kind}
                  options={options("pilgrimKind", PILGRIM_KINDS)}
                  onChange={(value) => void save(p, { kind: value as Pilgrim["kind"] })}
                  className={cn(
                    "mt-1 w-36 text-xs",
                    p.kind === "adult" ? "text-muted-foreground" : "border-blue-200 bg-blue-50 font-bold text-blue-800",
                  )}
                />
                <MahramLine pilgrim={p} status={statusOf(p)} trip={pkg} onChoose={() => setChoosingFor(p)} />
              </CardCell>
              <CardCell label={t("passport")}>
                <p dir="ltr" className="text-page-start font-mono font-bold text-gray-700">
                  {p.passport ?? "—"}
                </p>
                <PaperWarnings pilgrim={p} trip={pkg} />
                {files.has(p.id) && <DocumentsLine pilgrim={p} checks={files.get(p.id) ?? []} onOpen={() => setFileOf(p.id)} />}
              </CardCell>
              <CardCell label={t("visa")}>
                <div className="flex items-center gap-2 @max-3xl/table:flex-wrap @max-3xl/table:justify-end">
                  <Choice
                    label={t("visaStatusOf", { name: p.name })}
                    value={p.visaStatus}
                    options={options("visaStatus", VISA_STATUSES)}
                    onChange={(value) => void save(p, { visaStatus: value as VisaStatus })}
                    className={cn("w-32 rounded-full text-xs font-bold", VISA_STATUS_STYLE[p.visaStatus])}
                  />
                  <Cell
                    label={t("visaNumberOf", { name: p.name })}
                    placeholder={t("number")}
                    value={p.visaNumber}
                    maxLength={50}
                    onSave={(v) => save(p, { visaNumber: v })}
                    className="w-24"
                  />
                </div>
              </CardCell>
              <CardCell label={t("room")}>
                <div className="flex items-center gap-2 @max-3xl/table:flex-wrap @max-3xl/table:justify-end">
                  {takesBed(p.kind) ? (
                    <Choice
                      label={t("roomTypeOf", { name: p.name })}
                      value={p.roomType}
                      options={options("roomType", ROOM_TYPES)}
                      onChange={(value) => void save(p, { roomType: value as Pilgrim["roomType"] })}
                      className="w-24 text-xs"
                    />
                  ) : (
                    <span className="w-24 text-center text-xs text-muted-foreground">{t("noBed")}</span>
                  )}
                  <Cell
                    label={t("roomNumberOf", { name: p.name })}
                    placeholder={t("number")}
                    value={p.roomNumber}
                    maxLength={20}
                    onSave={(v) => save(p, { roomNumber: v })}
                    className="w-20"
                  />
                </div>
              </CardCell>
              <CardCell label={t("bus")}>
                <Cell
                  label={t("busOf", { name: p.name })}
                  placeholder={t("number")}
                  value={p.busNumber}
                  maxLength={20}
                  onSave={(v) => save(p, { busNumber: v })}
                  className="w-16"
                />
              </CardCell>
              <CardCell label={t("price")}>
                <Cell
                  label={t("priceOf", { name: p.name })}
                  value={String(p.price)}
                  inputMode="decimal"
                  check={(text) => priceRule.safeParse(text).error?.issues[0]?.message}
                  onSave={(v) => save(p, { price: Number(v) })}
                  className="w-24"
                />
              </CardCell>
              <CardCell layout="actions" className="text-center">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => onContract(p)}
                  aria-label={t("contractOf", { name: p.name })}
                  title={t("contractTitle")}
                >
                  <FileText aria-hidden />
                </Button>
              </CardCell>
            </CardRow>
          ))}
        </CardTableBody>
      </CardTable>
      <MahramDialog pilgrim={choosingFor} trip={pkg} onSave={(pilgrim, mahram) => save(pilgrim, { mahram })} onClose={() => setChoosingFor(null)} />
      <PilgrimFileDialog
        pilgrim={pkg.pilgrims.find((p) => p.id === fileOf) ?? null}
        checks={files.get(fileOf ?? "") ?? []}
        trip={pkg}
        onTick={save}
        onClose={() => setFileOf(null)}
      />
    </div>
  );
}

/** What does not suit the dates of the trip: red when the trip cannot go ahead like this, orange when it is to follow. */
function PaperWarnings({ pilgrim, trip }: { pilgrim: Pilgrim; trip: UmrahPackageDetail }) {
  const paperText = usePaperText();
  return paperWarnings(pilgrim, trip).map(({ kind, serious }) => (
    // Narrow, so a long warning does not push the contract button off the screen.
    <p key={kind} className={cn("max-w-40 text-xs font-bold text-balance whitespace-normal", serious ? "text-red-600" : "text-orange-700")}>
      {paperText(kind, pilgrim)}
    </p>
  ));
}

function Choice({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <Select value={value} onValueChange={(next) => next !== value && onChange(next)}>
      <SelectTrigger size="sm" aria-label={label} className={className}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** A small text field saved when left or on Enter; Escape gives the stored value back. */
function Cell({
  label,
  value,
  onSave,
  check,
  className,
  ...inputProps
}: {
  label: string;
  value: string | null;
  /** Resolves to false when refused. */
  onSave: (value: string) => Promise<boolean>;
  /** Message when the text cannot be saved. */
  check?: (text: string) => string | undefined;
  className?: string;
  placeholder?: string;
  maxLength?: number;
  inputMode?: "decimal";
}) {
  const stored = value ?? "";
  // What is being typed; null shows the stored value, so a saved change or a refetch appears by itself.
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const error = draft === null ? undefined : check?.(draft);

  const commit = async () => {
    const text = draft?.trim();
    if (text === undefined || saving) return;
    if (text !== stored && !error) {
      setSaving(true);
      await onSave(text);
      setSaving(false);
    }
    setDraft(null);
  };

  return (
    <Input
      {...inputProps}
      dir="ltr"
      aria-label={label}
      aria-invalid={!!error}
      title={error}
      autoComplete="off"
      value={draft ?? stored}
      readOnly={saving}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => void commit()}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") setDraft(null);
      }}
      className={cn("h-8 bg-card px-2 text-center text-xs", saving && "opacity-60", className)}
    />
  );
}
