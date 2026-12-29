"use client";

import { useId, useState } from "react";
import { Loader2 } from "lucide-react";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import { Dialog, DialogCancel, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useTyped } from "@/components/ui/window-guard";
import type { MahramRelation, Pilgrim, UmrahPackageDetail } from "@/lib/api/types";
import { isolated } from "@/lib/format";
import { useMahramText } from "@/lib/i18n/use-mahram-text";
import { useOptions } from "@/lib/i18n/use-options";
import { useStoredLabels } from "@/lib/i18n/use-stored-labels";
import { mahramCandidates, mahramWord, proposeMahram, relationsFor, type MahramStatus } from "@/lib/umrah/mahram";
import { cn } from "cn";

/** The API takes both, or null for nobody. */
export type MahramChoice = { pilgrimId: string; relation: MahramRelation } | null;

const STYLE: Record<Exclude<MahramStatus, "none">, string> = {
  chosen: "text-gray-600",
  left: "font-bold text-red-600",
  missing: "font-bold text-orange-700",
  unknown: "text-muted-foreground",
  optional: "text-muted-foreground",
};

/** Who a pilgrim travels with, or that someone is to be chosen, in words. */
export function useMahramLine() {
  const t = useTranslations("umrah.mahram");
  const mahramText = useMahramText();
  return (pilgrim: Pilgrim, status: Exclude<MahramStatus, "none">, trip: UmrahPackageDetail): string => {
    const who = mahramWord(pilgrim, trip);
    if (status === "chosen") return t(`${who}.chosen`, { name: mahramText(pilgrim, trip.pilgrims) ?? "—" });
    return status === "unknown" ? t("unknown") : t(`${who}.${status}`);
  };
}

/** Under a pilgrim's name: who they travel with, or that someone is to be chosen. Opens the choice. */
export function MahramLine({
  pilgrim,
  status,
  trip,
  onChoose,
}: {
  pilgrim: Pilgrim;
  status: MahramStatus;
  trip: UmrahPackageDetail;
  onChoose: () => void;
}) {
  const t = useTranslations("umrah.mahram");
  const stored = useStoredLabels();
  const mahramLine = useMahramLine();
  if (status === "none") return null;
  const who = mahramWord(pilgrim, trip);
  const note = pilgrim.mahramNote;
  const text = mahramLine(pilgrim, status, trip);
  return (
    <button
      type="button"
      onClick={onChoose}
      aria-haspopup="dialog"
      aria-label={t(`${who}.of`, { name: pilgrim.name, value: text })}
      // Narrow, so a long name does not push the contract button off the screen; taller on a phone, for a finger.
      className={cn(
        "mt-1 block max-w-44 cursor-pointer rounded-sm py-2.5 text-start text-xs text-balance whitespace-normal underline decoration-dotted underline-offset-4 hover:decoration-solid md:py-0.5",
        STYLE[status],
      )}
    >
      {text}
      {status !== "chosen" && note && (
        <span className="block font-normal text-muted-foreground">
          {t("note", { name: isolated(note.relation ? `${note.name} (${stored.relation(note.relation)})` : note.name) })}
        </span>
      )}
    </button>
  );
}

/** Chooses who a pilgrim travels with, among the people on the same programme. */
export function MahramDialog({
  pilgrim,
  trip,
  onSave,
  onClose,
}: {
  pilgrim: Pilgrim | null;
  trip: UmrahPackageDetail;
  /** Resolves to false when refused. */
  onSave: (pilgrim: Pilgrim, mahram: MahramChoice) => Promise<boolean>;
  onClose: () => void;
}) {
  return (
    <Dialog open={pilgrim !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
        {pilgrim && <Chooser key={pilgrim.id} pilgrim={pilgrim} trip={trip} onSave={(mahram) => onSave(pilgrim, mahram)} onDone={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function Chooser({
  pilgrim,
  trip,
  onSave,
  onDone,
}: {
  pilgrim: Pilgrim;
  trip: UmrahPackageDetail;
  onSave: (mahram: MahramChoice) => Promise<boolean>;
  onDone: () => void;
}) {
  const t = useTranslations("umrah.mahram");
  const common = useTranslations("common");
  const options = useOptions();
  const [personId, relationId] = [useId(), useId()];
  const candidates = mahramCandidates(pilgrim, trip.pilgrims, trip);
  // What the files already say is filled in; staff confirm it.
  const [proposed] = useState(() => proposeMahram(pilgrim, candidates, trip));
  const [chosenId, setChosenId] = useState(proposed.person?.id ?? "");
  const [relation, setRelation] = useState<MahramRelation | "">(proposed.relation);
  const [busy, setBusy] = useState(false);
  useTyped(chosenId !== (proposed.person?.id ?? "") || relation !== proposed.relation, busy);

  const who = mahramWord(pilgrim, trip);
  const person = candidates.find((p) => p.id === chosenId);
  const relations = relationsFor(pilgrim, person, trip);
  const groups = [
    { label: t("together"), people: candidates.filter((p) => p.bookingId === pilgrim.bookingId) },
    { label: t("others"), people: candidates.filter((p) => p.bookingId !== pilgrim.bookingId) },
  ].filter(({ people }) => people.length > 0);

  const choose = (id: string) => {
    setChosenId(id);
    // Another person: the relation is proposed again, never carried over from the first one.
    const next = candidates.find((p) => p.id === id);
    setRelation(next ? proposeMahram({ ...pilgrim, mahramId: null }, [next], trip).relation : "");
  };

  const save = async (mahram: MahramChoice) => {
    setBusy(true);
    const saved = await onSave(mahram);
    setBusy(false);
    if (saved) onDone();
  };

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (person && relation) void save({ pilgrimId: person.id, relation });
      }}
    >
      <DialogHeader>
        {/* Room for the close button on a phone. */}
        <DialogTitle className="pe-8 leading-snug">{t(`${who}.title`, { name: isolated(pilgrim.name) })}</DialogTitle>
        <DialogDescription>{t(`${who}.help`)}</DialogDescription>
      </DialogHeader>

      {candidates.length === 0 ? (
        <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">{t(`${who}.nobody`)}</p>
      ) : (
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor={personId}>{t(`${who}.person`)}</FieldLabel>
            <Select value={chosenId} onValueChange={choose}>
              <SelectTrigger id={personId} className="w-full bg-card data-[size=default]:h-10">
                <SelectValue placeholder={t("choose")} />
              </SelectTrigger>
              <SelectContent>
                {groups.map(({ label, people }) => (
                  <SelectGroup key={label}>
                    <SelectLabel>{label}</SelectLabel>
                    {people.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel htmlFor={relationId}>{t("relation", { name: isolated(pilgrim.name) })}</FieldLabel>
            <Select value={relation} onValueChange={(value) => setRelation(value as MahramRelation)}>
              <SelectTrigger id={relationId} className="w-full bg-card data-[size=default]:h-10">
                <SelectValue placeholder={t("choose")} />
              </SelectTrigger>
              <SelectContent>
                {options("mahramRelation", relations).map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </FieldGroup>
      )}

      <DialogFooter>
        <DialogCancel />
        {pilgrim.mahramRelation && (
          <Button type="button" variant="outline" disabled={busy} onClick={() => void save(null)}>
            {t(`${who}.remove`)}
          </Button>
        )}
        {candidates.length > 0 && (
          <Button type="submit" disabled={!person || !relation || busy}>
            {busy && <Loader2 className="animate-spin" aria-hidden />}
            {common("saveChanges")}
          </Button>
        )}
      </DialogFooter>
    </form>
  );
}
