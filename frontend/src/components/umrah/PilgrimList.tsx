"use client";

import type { ReactNode } from "react";
import { CheckCircle2, ChevronDown, CircleAlert, UserRound } from "lucide-react";
import { useTranslations } from "use-intl";
import { PRESSED } from "@/components/data/CardTable";
import type { Pilgrim, UmrahPackageDetail } from "@/lib/api/types";
import { isolated } from "@/lib/format";
import { usePaperText } from "@/lib/i18n/use-paper-text";
import { isComplete, type DocumentCheck } from "@/lib/umrah/documents";
import { needsMahram, type MahramStatus } from "@/lib/umrah/mahram";
import { paperWarnings } from "@/lib/umrah/papers";
import { takesBed } from "@/lib/umrah/travellers";
import { cn } from "cn";
import { useMahramLine } from "./Mahram";
import { useDocumentsText } from "./PilgrimFile";

/**
 * The pilgrims on a narrow screen: plain text, who and what is missing. There
 * is nothing to change by a slip while scrolling: a press opens the sheet of
 * one of them (PilgrimSheet).
 */
export function PilgrimList({
  pilgrims,
  trip,
  files,
  statusOf,
  onOpen,
}: {
  pilgrims: readonly Pilgrim[];
  trip: UmrahPackageDetail;
  /** The documents of each pilgrim; empty when the agency asks for none. */
  files: ReadonlyMap<string, DocumentCheck[]>;
  statusOf: (pilgrim: Pilgrim) => MahramStatus;
  onOpen: (pilgrim: Pilgrim) => void;
}) {
  return (
    <ul className="divide-y">
      {pilgrims.map((p) => (
        <li key={p.id}>
          <PilgrimRow pilgrim={p} trip={trip} checks={files.get(p.id)} status={statusOf(p)} onOpen={() => onOpen(p)} />
        </li>
      ))}
    </ul>
  );
}

function PilgrimRow({
  pilgrim,
  trip,
  checks,
  status,
  onOpen,
}: {
  pilgrim: Pilgrim;
  trip: UmrahPackageDetail;
  checks: DocumentCheck[] | undefined;
  status: MahramStatus;
  onOpen: () => void;
}) {
  const t = useTranslations("umrah.manifest");
  const labels = useTranslations("labels");
  const paperText = usePaperText();
  const mahramLine = useMahramLine();
  const documentsText = useDocumentsText();

  const warnings = paperWarnings(pilgrim, trip);
  const problems: Array<{ key: string; text: ReactNode; serious?: boolean }> = [
    ...warnings.filter(({ serious }) => serious).map(({ kind }) => ({ key: kind, text: paperText(kind, pilgrim), serious: true })),
    // Unknown: whether one is needed cannot be told.
    ...(needsMahram(status) || status === "unknown" ? [{ key: "mahram", text: mahramLine(pilgrim, status, trip), serious: status === "left" }] : []),
    ...warnings.filter(({ serious }) => !serious).map(({ kind }) => ({ key: kind, text: paperText(kind, pilgrim) })),
    ...(checks && !isComplete(checks) ? [{ key: "documents", text: documentsText(checks) }] : []),
  ];
  const Icon = problems.length > 0 ? CircleAlert : checks ? CheckCircle2 : UserRound;

  return (
    <button type="button" aria-haspopup="dialog" onClick={onOpen} className={cn(PRESSED, "w-full hover:bg-muted")}>
      <span
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-lg",
          problems.length > 0 ? "bg-orange-50 text-orange-700" : checks ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-600",
        )}
      >
        <Icon aria-hidden className="size-5" />
      </span>
      <span className="min-w-0 flex-1 space-y-0.5">
        {/* A long name takes its own line rather than being cut. */}
        <span className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="min-w-0 text-sm font-bold break-words text-gray-900">{pilgrim.name}</span>
          <span className="text-xs text-gray-600">
            {/* Who has no bed has no room either. */}
            {[
              pilgrim.kind !== "adult" && labels(`pilgrimKind.${pilgrim.kind}`),
              takesBed(pilgrim.kind) && labels(`roomType.${pilgrim.roomType}`),
              pilgrim.busNumber && t("onBus", { number: isolated(pilgrim.busNumber) }),
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </span>
        <span className="block text-xs text-gray-600">
          {problems.map(({ key, text, serious }, i) => (
            <span key={key}>
              {i > 0 && " · "}
              <span className={serious ? "font-bold text-red-600" : "text-orange-700"}>{text}</span>
            </span>
          ))}
          {problems.length === 0 &&
            (checks ? <span className="text-green-700">{documentsText(checks)}</span> : <bdi dir="ltr">{pilgrim.passport ?? "—"}</bdi>)}
        </span>
      </span>
      <ChevronDown aria-hidden className="size-4 shrink-0 -rotate-90 text-gray-400 rtl:rotate-90" />
    </button>
  );
}
