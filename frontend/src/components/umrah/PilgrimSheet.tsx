"use client";

import { useId, useState, type ReactNode } from "react";
import { FileText } from "lucide-react";
import { useTranslations } from "use-intl";
import { Cell, type CellSaved } from "@/components/form/Cell";
import { Button } from "@/components/ui/button";
import type { Pilgrim, UmrahPackageDetail } from "@/lib/api/types";
import { PILGRIM_KINDS, ROOM_TYPES } from "@/lib/api/values";
import { isolated } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { useOptions } from "@/lib/i18n/use-options";
import type { DocumentCheck } from "@/lib/umrah/documents";
import type { MahramStatus } from "@/lib/umrah/mahram";
import { packagePrice, takesBed } from "@/lib/umrah/travellers";
import { MahramLine } from "./Mahram";
import { PaperWarnings, SleepsIn } from "./PilgrimNotes";
import { Choice } from "./PilgrimFields";
import { PilgrimFileDialog, type PaperTicks } from "./PilgrimFile";

type SheetChange = Partial<Pick<Pilgrim, "kind" | "roomType" | "busNumber" | "price">> & PaperTicks;

/**
 * Everything about one pilgrim in one window, for screens without room for
 * the table: kind, room, bus, price, mahram, documents, contract. Each field
 * is saved by itself, as in the table.
 */
export function PilgrimSheet({
  pilgrim,
  checks,
  status,
  trip,
  checkPrice,
  onSave,
  onChooseMahram,
  onContract,
  onClose,
}: {
  pilgrim: Pilgrim | null;
  checks: readonly DocumentCheck[];
  status: MahramStatus;
  trip: UmrahPackageDetail;
  /** Why a price cannot be saved. */
  checkPrice: (text: string) => string | undefined;
  onSave: (pilgrim: Pilgrim, change: SheetChange) => Promise<CellSaved>;
  /** Both open over this window. */
  onChooseMahram: (pilgrim: Pilgrim) => void;
  onContract: (pilgrim: Pilgrim) => void;
  onClose: () => void;
}) {
  return (
    <PilgrimFileDialog
      pilgrim={pilgrim}
      checks={checks}
      trip={trip}
      onTick={async (p, ticks) => (await onSave(p, ticks)).ok}
      onClose={onClose}
      above={
        pilgrim && (
          <Fields
            key={pilgrim.id}
            pilgrim={pilgrim}
            signed={checks.some(({ document, state }) => document === "contract" && state === "ready")}
            status={status}
            trip={trip}
            checkPrice={checkPrice}
            onSave={(change) => onSave(pilgrim, change)}
            onChooseMahram={() => onChooseMahram(pilgrim)}
            onContract={() => onContract(pilgrim)}
          />
        )
      }
    />
  );
}

function Fields({
  pilgrim,
  signed,
  status,
  trip,
  checkPrice,
  onSave,
  onChooseMahram,
  onContract,
}: {
  pilgrim: Pilgrim;
  /** The agency follows contracts, and this one is signed. */
  signed: boolean;
  status: MahramStatus;
  trip: UmrahPackageDetail;
  checkPrice: (text: string) => string | undefined;
  onSave: (change: SheetChange) => Promise<CellSaved>;
  onChooseMahram: () => void;
  onContract: () => void;
}) {
  const t = useTranslations("umrah.manifest");
  const options = useOptions();
  const money = useMoney();
  /** Another kind or room was chosen here: the price agreed is kept. */
  const [moved, setMoved] = useState(false);
  /** The signature on a paper that says something else now; one signed again has another date. */
  const [outdated, setOutdated] = useState<string | null>(null);
  /** The programme's price was taken: the field starts again from it. */
  const [taken, setTaken] = useState(0);

  const save = async (change: SheetChange) => {
    const saved = await onSave(change);
    if (saved.ok) {
      if ("kind" in change || "roomType" in change) setMoved(true);
      if (signed) setOutdated(pilgrim.contractSignedAt);
    }
    return saved;
  };
  const listed = packagePrice(trip, pilgrim);
  const takeListed = async (price: number) => {
    if ((await save({ price })).ok) setTaken((n) => n + 1);
  };

  return (
    <div className="space-y-3">
      <PaperWarnings pilgrim={pilgrim} trip={trip} className="max-w-none" />
      <div className="grid grid-cols-2 items-start gap-3">
        <Labelled label={t("kind")}>
          <Choice
            label={t("kindOf", { name: pilgrim.name })}
            value={pilgrim.kind}
            options={options("pilgrimKind", PILGRIM_KINDS)}
            onChange={(value) => void save({ kind: value as Pilgrim["kind"] })}
            className={CONTROL}
          />
        </Labelled>
        <Labelled label={t("room")}>
          {takesBed(pilgrim.kind) ? (
            <Choice
              label={t("roomTypeOf", { name: pilgrim.name })}
              value={pilgrim.roomType}
              options={options("roomType", ROOM_TYPES)}
              onChange={(value) => void save({ roomType: value as Pilgrim["roomType"] })}
              className={CONTROL}
            />
          ) : (
            <p className="py-2.5 text-muted-foreground">{t("noBed")}</p>
          )}
          <SleepsIn pilgrim={pilgrim} pkg={trip} />
        </Labelled>
        <Labelled label={t("bus")}>
          <Cell
            label={t("busOf", { name: pilgrim.name })}
            placeholder={t("number")}
            value={pilgrim.busNumber}
            maxLength={20}
            onSave={(v) => onSave({ busNumber: v })}
            className={CONTROL}
          />
        </Labelled>
        <Labelled label={t("price")}>
          <Cell
            key={taken}
            label={t("priceOf", { name: pilgrim.name })}
            value={String(pilgrim.price)}
            kind="amount"
            check={checkPrice}
            onSave={(v) => save({ price: Number(v) })}
            className={CONTROL}
          />
        </Labelled>
      </div>
      {listed !== null && listed !== pilgrim.price && (
        <Note action={t("useListed")} onAction={() => void takeListed(listed)}>
          {t("priceListed", { price: money(listed) })}
        </Note>
      )}
      {listed === null && moved && <Note>{t("priceNone")}</Note>}
      {signed && outdated !== null && outdated === pilgrim.contractSignedAt && (
        <Note action={t("signAgain")} onAction={() => void onSave({ contractSigned: false })}>
          {t("contractChanged", { name: isolated(pilgrim.name) })}
        </Note>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <MahramLine pilgrim={pilgrim} status={status} trip={trip} onChoose={onChooseMahram} />
        <Button type="button" variant="outline" onClick={onContract} className="ms-auto">
          <FileText aria-hidden /> {t("contractTitle")}
        </Button>
      </div>
    </div>
  );
}

/** As tall as a finger, and text large enough for an iPhone not to zoom in. */
const CONTROL = "h-10 w-full bg-card text-base data-[size=sm]:h-10 md:text-sm";

/** The control has a name of its own for screen readers, with the pilgrim's. */
function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <p aria-hidden className="mb-1 text-xs text-muted-foreground">
        {label}
      </p>
      {children}
    </div>
  );
}

function Note({ children, action, onAction }: { children: ReactNode; action?: string; onAction?: () => void }) {
  const id = useId();
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
      <p id={id}>{children}</p>
      {action && (
        <Button type="button" variant="outline" size="sm" onClick={onAction} aria-describedby={id}>
          {action}
        </Button>
      )}
    </div>
  );
}
