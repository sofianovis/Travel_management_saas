"use client";

import { useState, type ReactNode } from "react";
import { Check, ChevronLeft, ChevronRight, Copy } from "lucide-react";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { FollowUpStep, Pilgrim, UmrahPackageDetail } from "@/lib/api/types";
import { copyText } from "@/lib/clipboard";
import { dayFirst, internationalPhone, isolated } from "@/lib/format";
import { useStoredLabels } from "@/lib/i18n/use-stored-labels";
import { cn } from "cn";
import { NumberField, StateChoice, type SaveStep } from "./StepTables";

/**
 * A pilgrim's details, each copied with one click, for typing on the ONPO and
 * Nusuk sites; then the next pilgrim of the list. The forms of those sites are
 * not public, so everything they may ask for is here, and dates and phone
 * numbers come in both usual forms (docs/PHASE_2_UMRAH.md, piece 5).
 */
export function PilgrimDetailsDialog({
  pkg,
  list,
  id,
  step,
  save,
  onMove,
  onClose,
}: {
  pkg: UmrahPackageDetail;
  /** Ids, in the order they are gone through. */
  list: readonly string[];
  /** The one shown; null closes the window. */
  id: string | null;
  /** The step on screen, marked here once typed. */
  step: FollowUpStep | null;
  save: SaveStep;
  onMove: (id: string) => void;
  onClose: () => void;
}) {
  const t = useTranslations("umrah.followUp");
  const labels = useTranslations("labels.followUpStep");
  const [copied, setCopied] = useState("");
  // Someone may have withdrawn since the window was opened.
  const pilgrims = list.flatMap((of) => pkg.pilgrims.find((p) => p.id === of) ?? []);
  const at = pilgrims.findIndex((p) => p.id === id);
  const pilgrim = at === -1 ? null : pilgrims[at];

  const move = (to: number) => {
    setCopied("");
    onMove(pilgrims[to].id);
  };

  return (
    <Dialog open={pilgrim !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
        {pilgrim && (
          <>
            <DialogHeader className="border-b p-4">
              {/* Room for the close button. */}
              <DialogTitle className="pe-8 leading-snug">{pilgrim.name}</DialogTitle>
              <DialogDescription>{t("details.help")}</DialogDescription>
              <p role="status" className="sr-only">
                {copied && t("details.copied", { label: copied })}
              </p>
            </DialogHeader>
            {/* Another person starts at the top, with nothing copied yet. */}
            <Details key={pilgrim.id} pilgrim={pilgrim} mahram={pkg.pilgrims.find((p) => p.id === pilgrim.mahramId)} onCopied={setCopied} />
            <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-muted/50 p-4">
              {step && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold">{labels(step)}</span>
                  <StateChoice pilgrim={pilgrim} step={step} save={save} />
                  <NumberField key={pilgrim.id} pilgrim={pilgrim} step={step} save={save} named className="w-36" />
                </div>
              )}
              <div className="ms-auto flex items-center gap-2">
                <span className="text-sm whitespace-nowrap text-muted-foreground">
                  {t("details.position", { position: at + 1, total: pilgrims.length })}
                </span>
                <Button variant="outline" size="icon" disabled={at === 0} onClick={() => move(at - 1)} aria-label={t("details.previous")}>
                  <ChevronLeft aria-hidden className="rtl:rotate-180" />
                </Button>
                <Button variant="outline" disabled={at === pilgrims.length - 1} onClick={() => move(at + 1)}>
                  {t("details.next")} <ChevronRight aria-hidden className="rtl:rotate-180" />
                </Button>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** The same date as typed in Algeria, then year first. */
const dates = (date: string | null) => (date ? [dayFirst(date), date] : []);
/** As it is on the file, then with its country. */
const phones = (phone: string | null) => {
  const abroad = phone && internationalPhone(phone);
  return phone ? [phone, ...(abroad && abroad !== phone ? [`+${abroad}`] : [])] : [];
};
const one = (value: string | null | undefined) => (value ? [value] : []);

function Details({ pilgrim: p, mahram, onCopied }: { pilgrim: Pilgrim; mahram: Pilgrim | undefined; onCopied: (label: string) => void }) {
  const t = useTranslations("umrah.followUp.details");
  const form = useTranslations("customers.form");
  const labels = useTranslations("labels");
  const stored = useStoredLabels();
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());

  // First and family names apart when the file has both, as forms ask for them; else the whole name.
  const names = (first: string | null, last: string | null, full: string | null, of: "" | "Latin") =>
    first && last
      ? [
          { label: form(`lastName${of}`), values: [last] },
          { label: form(`firstName${of}`), values: [first] },
        ]
      : [{ label: t(`fullName${of}`), values: one(full) }];

  const groups: Array<{ title: string; rows: Array<{ label: string; values: string[] }> }> = [
    {
      title: t("names"),
      rows: [
        ...names(p.firstNameLatin, p.lastNameLatin, p.nameLatin, "Latin"),
        ...names(p.firstName, p.lastName, p.name, ""),
        { label: form("fatherNameLatin"), values: one(p.fatherNameLatin) },
        { label: form("fatherName"), values: one(p.fatherName) },
        { label: form("grandfatherNameLatin"), values: one(p.grandfatherNameLatin) },
        { label: form("grandfatherName"), values: one(p.grandfatherName) },
      ],
    },
    {
      title: t("passport"),
      rows: [
        { label: form("passport"), values: one(p.passport) },
        { label: form("passportIssue"), values: dates(p.passportIssue) },
        { label: form("passportExpiry"), values: dates(p.passportExpiry) },
      ],
    },
    {
      title: t("identity"),
      rows: [
        { label: form("birthDate"), values: dates(p.dateOfBirth) },
        { label: form("birthPlace"), values: one(p.placeOfBirth) },
        { label: form("gender"), values: one(p.gender && labels(`gender.${p.gender}`)) },
        { label: form("nationality"), values: one(stored.nationality(p.nationality)) },
        { label: form("nin"), values: one(p.nin) },
        { label: form("profession"), values: one(p.profession) },
      ],
    },
    {
      title: t("contact"),
      rows: [
        { label: form("phone"), values: phones(p.phone) },
        { label: form("whatsapp"), values: phones(p.whatsapp) },
        { label: form("email"), values: one(p.email) },
        { label: form("address"), values: one(p.address) },
        { label: form("commune"), values: one(p.commune) },
        { label: form("wilaya"), values: one(p.wilaya) },
        { label: form("contactName"), values: one(p.contactName) },
        { label: form("contactPhone"), values: phones(p.contactPhone) },
      ],
    },
  ];
  if (mahram)
    groups.push({
      title: t("mahram"),
      rows: [
        { label: form("mahram"), values: [mahram.name, ...one(mahram.nameLatin)] },
        { label: form("mahramRelation"), values: one(p.mahramRelation && labels(`mahramRelation.${p.mahramRelation}`)) },
        { label: form("passport"), values: one(mahram.passport) },
      ],
    });

  const copy = async (key: string, label: string, value: string) => {
    if (!(await copyText(value))) return;
    setDone((before) => new Set(before).add(key));
    onCopied(label);
  };

  return (
    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
      {groups.map(({ title, rows }) => (
        <section key={title} aria-label={title}>
          <h3 className="mb-1 text-sm font-bold text-gray-800">{title}</h3>
          <dl className="divide-y">
            {rows.map(({ label, values }) => (
              <Row key={label} label={label}>
                {values.length === 0 ? (
                  <span className="py-1 text-sm text-muted-foreground">—</span>
                ) : (
                  values.map((value) => {
                    const key = `${title}:${label}:${value}`;
                    return <CopyButton key={key} label={label} value={value} done={done.has(key)} onCopy={() => void copy(key, label, value)} />;
                  })
                )}
              </Row>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1.5">
      <dt className="w-2/5 shrink-0 pt-1.5 text-xs text-muted-foreground">{label}</dt>
      <dd className="flex min-w-0 flex-1 flex-wrap gap-2">{children}</dd>
    </div>
  );
}

/** The value itself is the button. A tick stays on those copied, to see what is left to type. */
function CopyButton({ label, value, done, onCopy }: { label: string; value: string; done: boolean; onCopy: () => void }) {
  const t = useTranslations("umrah.followUp.details");
  const Icon = done ? Check : Copy;
  return (
    <button
      type="button"
      onClick={onCopy}
      aria-label={t("copy", { label, value: isolated(value) })}
      className={cn(
        "flex max-w-full cursor-pointer items-center gap-2 rounded-lg border bg-card px-2.5 py-1.5 text-start text-sm font-bold hover:bg-gray-100 max-md:py-2.5",
        done && "border-green-200 bg-green-50 text-green-800 hover:bg-green-100",
      )}
    >
      <bdi className="min-w-0 break-words">{value}</bdi>
      <Icon aria-hidden className={cn("size-3.5 shrink-0", !done && "text-muted-foreground")} />
    </button>
  );
}
