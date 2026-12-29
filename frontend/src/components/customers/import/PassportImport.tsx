"use client";

import { useRef, useState } from "react";
import { Loader2, RotateCcw } from "lucide-react";
import { useTranslations } from "use-intl";
import { cn } from "cn";
import { Section } from "@/components/data/Section";
import { Button } from "@/components/ui/button";
import { isolated } from "@/lib/format";
import { namesOf } from "@/lib/import/lines";
import { FilePicker } from "./FilePicker";
import { LoseLinesDialog } from "./LoseLinesDialog";
import { PhotoCard, useCardTitle } from "./PhotoCard";
import { SaveBar } from "./SaveBar";
import { startAt } from "./start-at";
import { StatusBadge } from "./StatusBadge";
import type { ImportLines } from "./use-import-lines";
import type { PassportBatch, PhotoLine } from "./use-passport-batch";

const ACCEPT = ".zip,application/zip,application/x-zip-compressed,image/jpeg,image/png,image/webp";

/** Names of files not read shown before "and 12 others". */
const NAMES_SHOWN = 5;

/** A group of passport photos (a ZIP, or chosen together): read one by one, compared by staff, then saved together. */
export function PassportImport({ batch, onOpenCustomer }: { batch: PassportBatch<ImportLines<PhotoLine>>; onOpenCustomer: (id: string) => void }) {
  const t = useTranslations("imports.passports");
  const all = useTranslations("imports");
  const card = useRef<HTMLDivElement>(null);
  const cardTitle = useCardTitle();
  const [asking, setAsking] = useState(false);
  const { reviewed, ignored, current, saving } = batch;

  if (batch.lines.length === 0) {
    return (
      <Section title={t("title")}>
        <FilePicker
          label={t("choose")}
          hint={t("hint")}
          privacy={t("privacy")}
          accept={ACCEPT}
          multiple
          opening={batch.opening}
          problem={batch.problem}
          onFiles={(files) => void batch.start(files)}
        />
      </Section>
    );
  }

  const total = reviewed.length;
  const done = reviewed.filter(({ status }) => status !== "reading").length;
  const names = ignored.slice(0, NAMES_SHOWN).map(isolated).join(", ");
  const toCard = () => startAt(card);

  return (
    <>
      <Section
        title={t("title")}
        description={
          <span role="status" className="flex items-center gap-2">
            {done < total && <Loader2 className="size-4 animate-spin" aria-hidden />}
            {done < total ? t("progress", { done, total }) : t("allRead", { total })}
          </span>
        }
        action={
          <Button type="button" variant="outline" disabled={saving !== null} onClick={() => (batch.unsaved ? setAsking(true) : batch.reset())}>
            <RotateCcw aria-hidden /> {all("again")}
          </Button>
        }
      >
        {ignored.length > 0 && (
          <p className="border-b border-gray-100 bg-amber-50 px-5 py-3 text-sm break-words text-amber-900">
            {t("ignored", { names: ignored.length > NAMES_SHOWN ? t("andMore", { names, count: ignored.length - NAMES_SHOWN }) : names })}
          </p>
        )}
        <div ref={card} tabIndex={-1} className="scroll-mt-4 outline-none" aria-label={current ? cardTitle(current) : undefined}>
          {current ? (
            <PhotoCard
              key={current.line.id}
              reviewed={current}
              batch={batch}
              saving={saving !== null}
              actions={{ onOpen: onOpenCustomer }}
              onNext={() => {
                batch.goOn();
                toCard();
              }}
              onConfirm={() => {
                batch.confirm(current.line.id);
                toCard();
              }}
            />
          ) : (
            <div className="flex flex-col items-center gap-3 p-8 text-center text-sm text-muted-foreground">
              <p>{t("nothingOpen")}</p>
              {batch.counts.todo > 0 && (
                <Button type="button" variant="outline" onClick={batch.goOn}>
                  {t("goOn")}
                </Button>
              )}
            </div>
          )}
        </div>
      </Section>

      <div className="mt-6">
        <Section title={t("list")}>
          <ul className="grid gap-2 p-3 sm:grid-cols-2 xl:grid-cols-3">
            {reviewed.map((entry) => {
              const { line, status } = entry;
              const { arabic, latin } = namesOf(line.values);
              return (
                <li key={line.id} className="min-w-0">
                  <button
                    type="button"
                    aria-current={current?.line.id === line.id || undefined}
                    disabled={status === "reading"}
                    onClick={() => {
                      batch.show(line.id);
                      toCard();
                    }}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 rounded-lg border p-3 text-start text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default",
                      current?.line.id === line.id ? "border-gray-800 bg-gray-100" : "border-gray-200 hover:bg-muted/50",
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-gray-900">
                        <bdi>{latin || arabic || t("noName")}</bdi>
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {line.id}. <bdi>{line.source.name}</bdi>
                      </span>
                    </span>
                    <StatusBadge status={status} />
                  </button>
                </li>
              );
            })}
          </ul>
        </Section>
      </div>

      <SaveBar list={batch} onAgain={batch.reset} />
      <LoseLinesDialog
        open={asking}
        onStay={() => setAsking(false)}
        onLeave={() => {
          setAsking(false);
          batch.reset();
        }}
      />
    </>
  );
}
