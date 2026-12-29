"use client";

import { useRef } from "react";
import { ImagePlus, Loader2, TriangleAlert, UserPlus, UserSearch } from "lucide-react";
import { useTranslations } from "use-intl";
import { cn } from "cn";
import { FilePicker } from "@/components/customers/import/FilePicker";
import { Notice } from "@/components/customers/import/LineNotices";
import { PhotoCard, useCardTitle } from "@/components/customers/import/PhotoCard";
import { startAt } from "@/components/customers/import/start-at";
import { StatusBadge } from "@/components/customers/import/StatusBadge";
import type { PhotoLine } from "@/components/customers/import/use-passport-batch";
import { FormAlert } from "@/components/form/FormAlert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogCancel, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useTyped } from "@/components/ui/window-guard";
import { businessToday, isolated } from "@/lib/format";
import { useStoredLabels } from "@/lib/i18n/use-stored-labels";
import { relationsFor } from "@/lib/import/family";
import { namesOf } from "@/lib/import/lines";
import type { ReviewedLine } from "@/lib/import/review";
import { passportWarning, type PaperTrip } from "@/lib/umrah/papers";
import { useFamilyPhotos, type Family, type FamilyPayer, type FamilyPhotos } from "./use-family-photos";

const PHOTOS = "image/jpeg,image/png,image/webp";
/** In the choice of what someone is: the one who pays, or a customer whose own family stays as it is. */
const PAYER = "payer";
const CUSTOMER = "customer";
/** The one who already pays the booking is among the photos too. */
const SELF = "self";

/** A whole family for a booking, from the photos of its passports. Opens over the booking, which it must not be inside of: both are forms. */
export function FamilyPhotosDialog({
  open,
  onClose,
  ...body
}: { open: boolean; onClose: () => void } & { payer: FamilyPayer | null; trip: PaperTrip; onAdd: (family: Family) => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        <Body {...body} />
      </DialogContent>
    </Dialog>
  );
}

function Body({ payer, trip, onAdd }: { payer: FamilyPayer | null; trip: PaperTrip; onAdd: (family: Family) => void }) {
  const t = useTranslations("umrah.familyPhotos");
  const passports = useTranslations("imports.passports");
  const imports = useTranslations("imports");
  const cardTitle = useCardTitle();
  const family = useFamilyPhotos(payer);
  const { batch, people, twice, saving } = family;
  const blocked = family.blocked ?? (twice && "twice");
  const { reviewed, current, ignored } = batch;
  const card = useRef<HTMLDivElement>(null);
  const started = reviewed.length > 0;
  useTyped(started, saving);

  const reading = reviewed.filter(({ status }) => status === "reading").length;
  const toCard = () => startAt(card);

  const add = async () => {
    const saved = await family.save();
    if (saved) onAdd(saved);
  };

  return (
    <>
      <DialogHeader className="shrink-0 border-b bg-muted/50 p-6 pe-12 max-sm:p-4 max-sm:pe-12">
        <DialogTitle className="text-xl font-bold">{t("title")}</DialogTitle>
        <DialogDescription className="text-xs">{t("description")}</DialogDescription>
      </DialogHeader>

      <div className="relative min-h-0 flex-1 overflow-y-auto">
        {started ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-5 py-3">
              <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                {reading > 0 && <Loader2 className="size-4 animate-spin" aria-hidden />}
                {reading > 0
                  ? passports("progress", { done: reviewed.length - reading, total: reviewed.length })
                  : passports("allRead", { total: reviewed.length })}
              </p>
              <AddPhotos disabled={batch.opening || saving} onFiles={(files) => void batch.add(files)} />
            </div>
            {(batch.problem || ignored.length > 0) && (
              <div className="space-y-2 px-5 pt-4">
                <FormAlert message={batch.problem ? imports(`fileErrors.${batch.problem}`) : undefined} />
                {ignored.length > 0 && (
                  <p className="text-sm break-words text-amber-900">{passports("ignored", { names: ignored.map(isolated).join(", ") })}</p>
                )}
              </div>
            )}
            <div ref={card} tabIndex={-1} className="outline-none" aria-label={current ? cardTitle(current) : undefined}>
              {current && (
                <PhotoCard
                  key={current.line.id}
                  reviewed={current}
                  batch={batch}
                  saving={saving}
                  fixed={family.payerFixed && family.payer?.line.id === current.line.id}
                  actions={{ onUse: (customer) => batch.change(current.line.id, (old) => ({ ...old, same: customer ?? undefined })) }}
                  notice={
                    <>
                      {twice?.line.id === current.line.id && (
                        <Notice icon={UserSearch} className="border-amber-300 bg-amber-50 text-amber-900">
                          <p>{t("twice")}</p>
                          <Button type="button" variant="outline" size="sm" className="bg-white" onClick={() => family.setApart(current.line.id)}>
                            {imports("another")}
                          </Button>
                        </Notice>
                      )}
                      <ShortPassport reviewed={current} trip={trip} />
                    </>
                  }
                  onNext={() => {
                    batch.goOn();
                    toCard();
                  }}
                  onConfirm={() => {
                    batch.confirm(current.line.id);
                    toCard();
                  }}
                />
              )}
            </div>
            <Who
              family={family}
              payer={payer}
              onShow={(id) => {
                batch.show(id);
                toCard();
              }}
            />
          </>
        ) : (
          <FilePicker
            label={t("choose")}
            hint={t("hint")}
            privacy={passports("privacy")}
            accept={PHOTOS}
            multiple
            opening={batch.opening}
            problem={batch.problem}
            onFiles={(files) => void batch.start(files)}
          />
        )}
      </div>

      <DialogFooter className="m-0 shrink-0 border-t bg-card p-4 sm:items-center">
        {started && (
          <div role="status" className="me-auto text-sm text-gray-700 max-sm:order-last">
            {batch.checkFailed ? (
              <span className="flex flex-wrap items-center gap-2 text-destructive">
                {imports("checkFailed")}
                <Button type="button" variant="outline" size="sm" onClick={batch.askAgain}>
                  {imports("retry")}
                </Button>
              </span>
            ) : (
              blocked && (
                <span className="flex flex-wrap items-center gap-2">
                  {t(`blocked.${blocked}`)}
                  {blocked === "twice" && twice && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        batch.show(twice.line.id);
                        toCard();
                      }}
                    >
                      {t("see")}
                    </Button>
                  )}
                </span>
              )
            )}
          </div>
        )}
        <DialogCancel />
        {started && (
          <Button type="button" disabled={blocked !== null || saving} onClick={() => void add()}>
            {saving ? <Loader2 className="animate-spin" aria-hidden /> : <UserPlus aria-hidden />}
            {t("add", { count: people.length })}
          </Button>
        )}
      </DialogFooter>
    </>
  );
}

/** One more photo, or several: on a phone they are often taken one by one. */
function AddPhotos({ disabled, onFiles }: { disabled: boolean; onFiles: (files: File[]) => void }) {
  const t = useTranslations("umrah.familyPhotos");
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => input.current?.click()}>
        <ImagePlus aria-hidden /> {t("more")}
      </Button>
      <input
        ref={input}
        type="file"
        accept={PHOTOS}
        multiple
        className="hidden"
        aria-label={t("more")}
        disabled={disabled}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = ""; // choosing the same file again still fires onChange
          if (files.length > 0) onFiles(files);
        }}
      />
    </>
  );
}

/** A passport that ends before the trip does, or too soon after it. One already expired is said by the card itself. */
function ShortPassport({ reviewed: { line, status }, trip }: { reviewed: ReviewedLine<PhotoLine>; trip: PaperTrip }) {
  const t = useTranslations("umrah.familyPhotos");
  const passportExpiry = line.problems.passportExpiry ? "" : line.values.passportExpiry;
  if (line.pending || status === "skipped" || !passportExpiry || passportExpiry < businessToday()) return null;
  const warning = passportWarning({ passportExpiry, passportRenewing: false, passportExpected: null }, trip);
  if (!warning) return null;
  return (
    <Notice
      icon={TriangleAlert}
      className={warning.serious ? "border-red-200 bg-red-50 font-bold text-red-700" : "border-amber-300 bg-amber-50 text-amber-900"}
    >
      <p>{t(warning.serious ? "endsBefore" : "endsSoon")}</p>
    </Notice>
  );
}

/** Everyone read, with what each one is to the payer. A press on a name shows the passport again. */
function Who({ family, payer, onShow }: { family: FamilyPhotos; payer: FamilyPayer | null; onShow: (id: number) => void }) {
  const t = useTranslations("umrah.familyPhotos");
  const passports = useTranslations("imports.passports");
  const stored = useStoredLabels();
  const { batch, saving } = family;
  const coming = new Set(family.people.map(({ line }) => line.id));

  return (
    <section className="border-t border-gray-100 p-5" aria-label={t("who")}>
      <h3 className="font-bold text-gray-900">{t("who")}</h3>
      <p className="mt-0.5 mb-3 text-xs text-muted-foreground">{payer ? t("whoOf", { name: isolated(payer.name) }) : t("whoPays")}</p>
      <ul className="divide-y rounded-xl border">
        {batch.reviewed.map((person) => {
          const { line, status, match } = person;
          const { arabic, latin } = namesOf(line.values);
          const customer = line.saved ?? match?.holder ?? line.same;
          const name = customer?.name ?? (latin || arabic || passports("noName"));
          const shown = batch.current?.line.id === line.id;
          const isCustomer = status === "known" || status === "saved";
          const pays = family.payer?.line.id === line.id;
          const choices = [
            ...(payer || (family.payerFixed && !pays) ? [] : [{ value: PAYER, label: t("pays") }]),
            ...(isCustomer
              ? [{ value: CUSTOMER, label: t("customer") }]
              : [
                  ...(payer ? [{ value: SELF, label: t("self") }] : []),
                  ...relationsFor(line.values.gender).map((value) => ({ value: value as string, label: stored.relation(value) })),
                ]),
          ];
          return (
            <li key={line.id} className={cn("flex flex-wrap items-center gap-3 p-3", shown && "bg-gray-50")}>
              <button
                type="button"
                aria-current={shown || undefined}
                disabled={status === "reading"}
                onClick={() => onShow(line.id)}
                className="flex min-w-48 flex-1 items-center justify-between gap-3 rounded-lg text-start text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="min-w-0 truncate font-medium text-gray-900 underline-offset-4 hover:underline">
                  <bdi>{status === "reading" ? line.source.name : name}</bdi>
                </span>
                <StatusBadge status={status} />
              </button>
              {coming.has(line.id) && choices.length > 1 && (
                <Select
                  value={pays ? PAYER : isCustomer ? CUSTOMER : family.relation(person)}
                  disabled={saving || status === "saved" || (pays && family.payerFixed)}
                  onValueChange={(next) => {
                    if (next === PAYER) family.choosePayer(line.id);
                    else if (next === SELF && payer) batch.change(line.id, (old) => ({ ...old, same: { id: payer.id, name: payer.name } }));
                    else family.setRelation(line.id, next);
                  }}
                >
                  <SelectTrigger aria-label={t("roleOf", { name: isolated(name) })} className="w-44 bg-card data-[size=default]:h-10 max-sm:w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {choices.map((choice) => (
                      <SelectItem key={choice.value} value={choice.value}>
                        {choice.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
