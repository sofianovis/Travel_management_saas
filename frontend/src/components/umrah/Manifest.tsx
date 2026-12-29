"use client";

import { CardCell, CardRow, CardTable, CardTableBody, CardTableHeader, CardTableStatus } from "@/components/data/CardTable";
import { NothingYet } from "@/components/data/NothingYet";
import { useNarrow } from "@/components/data/use-narrow";
import { Cell } from "@/components/form/Cell";
import { SearchInput } from "@/components/form/SearchInput";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { FileText, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import { TableHead } from "@/components/ui/table";
import { api } from "@/lib/api/client";
import { queryKeys, useAgencySettings, useApiAction } from "@/lib/api/queries";
import type { Pilgrim, UmrahPackageDetail } from "@/lib/api/types";
import { PILGRIM_KINDS, ROOM_TYPES } from "@/lib/api/values";
import { isolatedDay } from "@/lib/format";
import { amountText } from "@/lib/forms/fields";
import { tr } from "@/lib/i18n/browser";
import { useMoney } from "@/lib/i18n/use-money";
import { useOptions } from "@/lib/i18n/use-options";
import { useStoredLabels } from "@/lib/i18n/use-stored-labels";
import { textMatcher } from "@/lib/search-text";
import { isComplete, type DocumentCheck } from "@/lib/umrah/documents";
import { mahramStatus, needsMahram } from "@/lib/umrah/mahram";
import { packagePrice, takesBed } from "@/lib/umrah/travellers";
import { cn } from "cn";
import { MahramDialog, MahramLine, type MahramChoice } from "./Mahram";
import { PilgrimList } from "./PilgrimList";
import { PilgrimSheet } from "./PilgrimSheet";
import { PaperWarnings, SleepsIn } from "./PilgrimNotes";
import { replacePilgrims } from "./pilgrim-cache";
import { Choice } from "./PilgrimFields";
import { DocumentsLine, PilgrimFileDialog, type PaperTicks } from "./PilgrimFile";
import { UMRAH_KEYS } from "./umrah-utils";

type PilgrimChange = Partial<Pick<Pilgrim, "kind" | "roomType" | "busNumber" | "price">> &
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
const checkPrice = (text: string) => priceRule.safeParse(text).error?.issues[0]?.message;

/**
 * The travellers with their kind, mahram, type of room, bus and price, edited in place. Each
 * field is saved when left (or on Enter); a refused value stays in it, with the
 * reason. Their rooms are arranged on their own tab. Without room for the table,
 * a list of plain text, and one window for each pilgrim.
 */
export function Manifest({
  pkg,
  files,
  search,
  onSearch,
  shownFiles,
  onShowFiles,
  withoutMahram,
  onWithoutMahram,
  onBook,
  onContract,
}: {
  pkg: UmrahPackageDetail;
  /** The documents of each pilgrim (packageFiles); empty when the agency asks for none. */
  files: ReadonlyMap<string, DocumentCheck[]>;
  search: string;
  onSearch: (text: string) => void;
  shownFiles: FilesFilter | null;
  onShowFiles: (filter: FilesFilter | null) => void;
  /** Only those who still need a mahram or a companion. */
  withoutMahram: boolean;
  onWithoutMahram: (on: boolean) => void;
  /** Another booking on this programme; left out when it takes no more. */
  onBook?: () => void;
  onContract: (pilgrim: Pilgrim) => void;
}) {
  const t = useTranslations("umrah.manifest");
  const book = useTranslations("umrah.package");
  const options = useOptions();
  const stored = useStoredLabels();
  const client = useQueryClient();
  const run = useApiAction();
  const money = useMoney();
  const [choosingFor, setChoosingFor] = useState<Pilgrim | null>(null);
  const [fileOf, setFileOf] = useState<string | null>(null);
  const [sheetOf, setSheetOf] = useState<string | null>(null);
  /** This opening of the sheet, for an answer that comes back later; null while it is closed. */
  const opening = useRef<object | null>(null);
  useEffect(() => {
    opening.current = sheetOf === null ? null : {};
    return () => void (opening.current = null);
  }, [sheetOf]);
  /** The last change sent, until it is answered. */
  const sending = useRef<Promise<unknown> | null>(null);
  const [box, narrow] = useNarrow();
  const sheet = pkg.pilgrims.find((p) => p.id === sheetOf) ?? null;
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

  const sayWhatFollows = (pilgrim: Pilgrim, change: PilgrimChange) => {
    if ("kind" in change || "roomType" in change) offerPrice(pilgrim);
    if ("kind" in change || "roomType" in change || "price" in change) askNewContract(pilgrim);
  };

  const send = async (pilgrim: Pilgrim, change: PilgrimChange) => {
    // A price moves the booking's balance and the activity log, a kind the seats taken; the rest only touches this list and customers' trips.
    const keys = "price" in change || "kind" in change ? UMRAH_KEYS : [[...queryKeys.customers, "detail"]];
    const answer = run(() => api.patch<Pilgrim>(`/umrah/pilgrims/${pilgrim.id}`, change), { invalidate: keys });
    sending.current = answer;
    const result = await answer;
    if (result.ok) replacePilgrims(client, pkg.id, [result.data]);
    return result;
  };
  const save = async (pilgrim: Pilgrim, change: PilgrimChange) => {
    const result = await send(pilgrim, change);
    if (result.ok) sayWhatFollows(result.data, change);
    return result;
  };
  /** The sheet says what follows in its own words, unless it was closed before the answer came. */
  const saveFromSheet = async (pilgrim: Pilgrim, change: PilgrimChange) => {
    const from = opening.current;
    const result = await send(pilgrim, change);
    if (result.ok && opening.current !== from) sayWhatFollows(result.data, change);
    return result;
  };
  const isSaved = async (pilgrim: Pilgrim, change: PilgrimChange) => (await save(pilgrim, change)).ok;

  /** With the price just typed: leaving its field for the button only starts to save it. */
  const printContract = async (pilgrim: Pilgrim) => {
    await sending.current;
    onContract(pilgrim);
  };

  const matches = textMatcher(search);
  const alone = pkg.pilgrims.filter((p) => needsMahram(statusOf(p))).length;
  const fileState = (p: Pilgrim): FilesFilter => (isComplete(files.get(p.id) ?? []) ? "complete" : "incomplete");
  const shown = pkg.pilgrims.filter(
    (p) =>
      (!shownFiles || files.size === 0 || fileState(p) === shownFiles) &&
      (!withoutMahram || needsMahram(statusOf(p))) &&
      (!search.trim() || matches([p.name, p.nameLatin, p.passport])),
  );

  if (pkg.pilgrims.length === 0)
    return (
      <div className="py-12">
        <NothingYet text={t("empty")}>
          {onBook && (
            <Button onClick={onBook}>
              <UserPlus aria-hidden /> {book("book")}
            </Button>
          )}
        </NothingYet>
      </div>
    );

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b p-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("filter")}>
          {(alone > 0 || withoutMahram) && (
            <button
              type="button"
              aria-pressed={withoutMahram}
              onClick={() => onWithoutMahram(!withoutMahram)}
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
        <SearchInput value={search} onChange={onSearch} label={t("search")} placeholder={t("searchHint")} className="min-w-60 flex-1 sm:max-w-72" />
      </div>

      {/* What fits the room there is, and only that: a table of a big group is slow to draw on a phone. */}
      <div ref={box}>
        {narrow === true &&
          (shown.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">{t("noMatch")}</p>
          ) : (
            <PilgrimList pilgrims={shown} trip={pkg} files={files} statusOf={statusOf} onOpen={(p) => setSheetOf(p.id)} />
          ))}
        {narrow === false && (
          <CardTable>
            <CardTableHeader>
              <TableHead className="ps-6">{t("pilgrim")}</TableHead>
              <TableHead>{t("passport")}</TableHead>
              <TableHead>{t("room")}</TableHead>
              <TableHead>{t("bus")}</TableHead>
              <TableHead>{t("price")}</TableHead>
              <TableHead className="text-center">{t("contract")}</TableHead>
            </CardTableHeader>
            <CardTableBody>
              {shown.length === 0 && <CardTableStatus loading={false} columns={6} empty={t("noMatch")} />}
              {shown.map((p) => (
                <CardRow key={p.id}>
                  <CardCell layout="title" className="ps-6">
                    {/* In a table, the choice stands beside the name when there is room. */}
                    <div className="as-table:flex as-table:flex-wrap as-table:items-center as-table:justify-between as-table:gap-x-3">
                      <div>
                        <p className="font-bold text-gray-900">{p.name}</p>
                        <p className="text-xs text-gray-500">
                          {[stored.nationality(p.nationality), p.dateOfBirth && isolatedDay(p.dateOfBirth)].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                      <Choice
                        label={t("kindOf", { name: p.name })}
                        value={p.kind}
                        options={options("pilgrimKind", PILGRIM_KINDS)}
                        onChange={(value) => void save(p, { kind: value as Pilgrim["kind"] })}
                        className={cn(
                          "w-36 text-xs as-cards:mt-1",
                          p.kind === "adult" ? "text-muted-foreground" : "border-blue-200 bg-blue-50 font-bold text-blue-800",
                        )}
                      />
                    </div>
                    <MahramLine pilgrim={p} status={statusOf(p)} trip={pkg} onChoose={() => setChoosingFor(p)} />
                  </CardCell>
                  <CardCell label={t("passport")}>
                    <p dir="ltr" className="text-page-start font-mono font-bold text-gray-700">
                      {p.passport ?? "—"}
                    </p>
                    <PaperWarnings pilgrim={p} trip={pkg} />
                    {files.has(p.id) && <DocumentsLine pilgrim={p} checks={files.get(p.id) ?? []} onOpen={() => setFileOf(p.id)} />}
                  </CardCell>
                  <CardCell label={t("room")}>
                    {takesBed(p.kind) ? (
                      <Choice
                        label={t("roomTypeOf", { name: p.name })}
                        value={p.roomType}
                        options={options("roomType", ROOM_TYPES)}
                        onChange={(value) => void save(p, { roomType: value as Pilgrim["roomType"] })}
                        className="w-28 text-xs"
                      />
                    ) : (
                      <span className="text-xs text-muted-foreground">{t("noBed")}</span>
                    )}
                    <SleepsIn pilgrim={p} pkg={pkg} />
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
                      kind="amount"
                      check={checkPrice}
                      onSave={(v) => save(p, { price: Number(v) })}
                      className="w-24"
                    />
                  </CardCell>
                  <CardCell layout="actions" className="text-center">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => void printContract(p)}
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
        )}
      </div>
      <PilgrimSheet
        pilgrim={sheet}
        checks={files.get(sheet?.id ?? "") ?? []}
        status={sheet ? statusOf(sheet) : "none"}
        trip={pkg}
        checkPrice={checkPrice}
        onSave={saveFromSheet}
        onChooseMahram={setChoosingFor}
        onContract={(p) => void printContract(p)}
        onClose={() => setSheetOf(null)}
      />
      <MahramDialog
        pilgrim={choosingFor}
        trip={pkg}
        onSave={(pilgrim, mahram) => isSaved(pilgrim, { mahram })}
        onClose={() => setChoosingFor(null)}
      />
      <PilgrimFileDialog
        pilgrim={pkg.pilgrims.find((p) => p.id === fileOf) ?? null}
        checks={files.get(fileOf ?? "") ?? []}
        trip={pkg}
        onTick={isSaved}
        onClose={() => setFileOf(null)}
      />
    </div>
  );
}
