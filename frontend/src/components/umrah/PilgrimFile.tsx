"use client";

import { useState, type ReactNode } from "react";
import { CheckCircle2, CircleAlert, Pencil } from "lucide-react";
import { useTranslations } from "use-intl";
import { CustomerFormDialog, type CustomerFormTarget } from "@/components/customers/CustomerFormDialog";
import { CustomerProfileDialog } from "@/components/customers/CustomerProfileDialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCustomer } from "@/lib/api/queries";
import type { Customer, Pilgrim, PilgrimDocument, UmrahPackageDetail } from "@/lib/api/types";
import { businessToday, isolated, isolatedDay } from "@/lib/format";
import { useStoredLabels } from "@/lib/i18n/use-stored-labels";
import { usePaperText } from "@/lib/i18n/use-paper-text";
import { isComplete, type DocumentCheck } from "@/lib/umrah/documents";
import { vaccineEnd } from "@/lib/umrah/papers";
import { cn } from "cn";
import { useSignContract } from "./use-sign-contract";

/** More names than this do not fit under a passport number: they are counted instead. */
const NAMED = 3;

/** The documents still missing, or that the file is complete, in words. */
export function useDocumentsText() {
  const t = useTranslations("umrah.documents");
  const label = useTranslations("labels.pilgrimDocument");
  const common = useTranslations("common");
  return (checks: readonly DocumentCheck[]): string => {
    if (isComplete(checks)) return t("complete");
    const gaps = checks.filter(({ state }) => state !== "ready");
    if (gaps.length > NAMED) return t("count", { count: gaps.length, total: checks.length });
    const missing = gaps.filter(({ state }) => state === "missing");
    // What does not suit the trip is already said beside this.
    if (missing.length === 0) return t("incomplete");
    return t("missing", { documents: missing.map(({ document }) => label(document).toLowerCase()).join(common("comma")) });
  };
}

/** Under a pilgrim's passport: the documents still missing, or that the file is complete. Opens the file. */
export function DocumentsLine({ pilgrim, checks, onOpen }: { pilgrim: Pilgrim; checks: readonly DocumentCheck[]; onOpen: () => void }) {
  const t = useTranslations("umrah.documents");
  const complete = isComplete(checks);
  const text = useDocumentsText()(checks);
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-haspopup="dialog"
      aria-label={t("of", { name: pilgrim.name, value: text })}
      // Narrow, like the warnings above it; taller on a phone, for a finger.
      className={cn(
        "block max-w-40 cursor-pointer rounded-sm py-2.5 text-start text-xs text-balance whitespace-normal underline decoration-dotted underline-offset-4 hover:decoration-solid md:py-0.5",
        complete ? "text-green-700" : "text-orange-700",
      )}
    >
      {text}
    </button>
  );
}

type FormTab = Extract<CustomerFormTarget, { kind: "edit" }>["tab"];
/** Where each document is filled in on the customer's form; the others are ticked here. */
const FORM_TAB: Partial<Record<PilgrimDocument, FormTab>> = {
  passport: "profile",
  passport_scan: "files",
  passport_validity: "profile",
  photo: "files",
  vaccine: "pilgrim",
  vaccine_scan: "files",
};

/** The API's names of the two ticks. */
export type PaperTicks = { contractSigned?: boolean; parentalConsent?: boolean };

/**
 * A pilgrim's file: every document the agency asks for, with what is missing.
 * Those of the customer are completed on the customer's form, opened on the
 * right tab; the file comes back when it is closed.
 */
export function PilgrimFileDialog({
  pilgrim,
  checks,
  trip,
  onTick,
  onClose,
  above,
}: {
  pilgrim: Pilgrim | null;
  checks: readonly DocumentCheck[];
  trip: UmrahPackageDetail;
  /** Resolves to false when refused. */
  onTick: (pilgrim: Pilgrim, ticks: PaperTicks) => Promise<boolean>;
  onClose: () => void;
  /** More about the pilgrim, before the documents (PilgrimSheet). Other windows then open over this one, which keeps what is typed. */
  above?: ReactNode;
}) {
  const [form, setForm] = useState<CustomerFormTarget | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);

  return (
    <>
      <Dialog open={pilgrim !== null && (above ? true : form === null && viewing === null)} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
          {pilgrim && (
            <PilgrimFile
              key={pilgrim.id}
              pilgrim={pilgrim}
              checks={checks}
              trip={trip}
              above={above}
              onTick={(ticks) => onTick(pilgrim, ticks)}
              onEdit={(customer, tab) => setForm({ kind: "edit", customer, tab })}
            />
          )}
        </DialogContent>
      </Dialog>
      <CustomerFormDialog
        target={form}
        onClose={() => setForm(null)}
        onOpenCustomer={(id) => {
          setForm(null);
          setViewing(id);
        }}
      />
      {/* Another customer who holds the passport number just typed. */}
      <CustomerProfileDialog
        customerId={viewing}
        onClose={() => setViewing(null)}
        onEdit={(customer) => {
          setViewing(null);
          setForm({ kind: "edit", customer });
        }}
      />
    </>
  );
}

function PilgrimFile({
  pilgrim,
  checks,
  trip,
  above,
  onTick,
  onEdit,
}: {
  pilgrim: Pilgrim;
  checks: readonly DocumentCheck[];
  trip: UmrahPackageDetail;
  above?: ReactNode;
  onTick: (ticks: PaperTicks) => Promise<boolean>;
  onEdit: (customer: Customer, tab: FormTab) => void;
}) {
  const t = useTranslations("umrah.documents");
  const label = useTranslations("labels.pilgrimDocument");
  const stored = useStoredLabels();
  const paperText = usePaperText();
  const signBooking = useSignContract(trip.id);
  // While it is refetched after a change, the copy at hand is the old one: editing it would undo that change.
  const { data: customer, isFetching } = useCustomer(pilgrim.customerId);
  const [busy, setBusy] = useState(false);

  const booking = trip.bookings.find((b) => b.id === pilgrim.bookingId);
  const unsigned = trip.pilgrims.filter((p) => p.bookingId === pilgrim.bookingId && !p.contractSignedAt).length;
  const ready = checks.filter(({ state }) => state === "ready").length;

  const progress = t("progress", { ready, total: checks.length });

  const during = async (change: Promise<boolean>) => {
    setBusy(true);
    await change;
    setBusy(false);
  };

  /** What is known of a document that counts. */
  const known = (document: PilgrimDocument): string | null => {
    const date = (value: string | null) => value && isolated(value);
    switch (document) {
      case "passport":
        return date(pilgrim.passport);
      case "passport_validity":
        return pilgrim.passportExpiry && t("until", { date: isolatedDay(pilgrim.passportExpiry) });
      case "vaccine":
        return pilgrim.meningitisDate && t("until", { date: isolatedDay(vaccineEnd(pilgrim.meningitisDate, pilgrim.meningitisType)) });
      default:
        return null;
    }
  };

  const ticked = (since: string | null, by: string | null) =>
    since &&
    (by ? t("tickedBy", { date: isolatedDay(businessToday(new Date(since))), name: isolated(by) }) : isolatedDay(businessToday(new Date(since))));

  return (
    <div className="space-y-4">
      <DialogHeader>
        {/* Room for the close button on a phone. */}
        <DialogTitle className="pe-8 leading-snug">{above ? pilgrim.name : t("title", { name: isolated(pilgrim.name) })}</DialogTitle>
        <DialogDescription>
          {above
            ? [
                stored.nationality(pilgrim.nationality),
                pilgrim.dateOfBirth && isolatedDay(pilgrim.dateOfBirth),
                pilgrim.passport && isolated(pilgrim.passport),
              ]
                .filter(Boolean)
                .join(" · ") || "—"
            : progress}
        </DialogDescription>
      </DialogHeader>
      {above}
      {above && checks.length > 0 && <h3 className="border-t pt-3 font-bold text-gray-800">{progress}</h3>}
      {checks.length > 0 && (
        <ul className="divide-y rounded-xl border">
          {checks.map(({ document, state, reason }) => {
            const tab = FORM_TAB[document];
            if (tab) {
              return (
                <Row
                  key={document}
                  state={state}
                  label={label(document)}
                  detail={reason ? paperText(reason, pilgrim) : state === "ready" ? known(document) : t("absent")}
                >
                  {state !== "ready" && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!customer || isFetching}
                      onClick={() => customer && onEdit(customer, tab)}
                      aria-label={t("fillLabel", { document: label(document) })}
                    >
                      <Pencil aria-hidden /> {t("fill")}
                    </Button>
                  )}
                </Row>
              );
            }
            const contract = document === "contract";
            const others = contract && state !== "ready" && unsigned > 1;
            return (
              <Row
                key={document}
                state={state}
                label={label(document)}
                detail={
                  contract ? ticked(pilgrim.contractSignedAt, pilgrim.contractSignedBy) : ticked(pilgrim.parentalConsentAt, pilgrim.parentalConsentBy)
                }
                tick={{
                  checked: state === "ready",
                  disabled: busy,
                  onChange: (on) => void during(onTick(contract ? { contractSigned: on } : { parentalConsent: on })),
                }}
              >
                {others && booking && (
                  <Button variant="outline" size="sm" disabled={busy} onClick={() => void during(signBooking(booking.id, true))}>
                    {t("wholeBooking", { count: unsigned })}
                  </Button>
                )}
              </Row>
            );
          })}
        </ul>
      )}
      {checks.length > 0 && <p className="text-xs text-muted-foreground">{t("help")}</p>}
    </div>
  );
}

function Row({
  state,
  label,
  detail,
  tick,
  children,
}: {
  state: DocumentCheck["state"];
  label: string;
  detail: ReactNode;
  /** For the papers staff say they hold. */
  tick?: { checked: boolean; disabled: boolean; onChange: (on: boolean) => void };
  children?: ReactNode;
}) {
  const t = useTranslations("umrah.documents");
  const ready = state === "ready";
  const text = (
    <span className="min-w-0 flex-1">
      <span className="block font-bold">{label}</span>
      {detail && <span className={cn("block text-xs", ready ? "text-muted-foreground" : "text-orange-700")}>{detail}</span>}
    </span>
  );
  return (
    <li className="flex flex-wrap items-center gap-3 p-3 text-sm">
      {tick ? (
        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
          <Checkbox checked={tick.checked} disabled={tick.disabled} onCheckedChange={(on) => tick.onChange(on === true)} />
          {text}
        </label>
      ) : (
        <>
          {ready ? (
            <CheckCircle2 role="img" aria-label={t("ready")} className="size-4 shrink-0 text-green-600" />
          ) : (
            <CircleAlert role="img" aria-label={t("notReady")} className="size-4 shrink-0 text-orange-600" />
          )}
          {text}
        </>
      )}
      {children}
    </li>
  );
}
