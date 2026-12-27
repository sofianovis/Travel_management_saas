"use client";

import { useRef, useState } from "react";
import { useTranslations } from "use-intl";
import { Section } from "@/components/data/Section";
import { ExcelColumns } from "./ExcelColumns";
import { ExcelLines } from "./ExcelLines";
import { FilePicker } from "./FilePicker";
import { LoseLinesDialog } from "./LoseLinesDialog";
import { SaveBar } from "./SaveBar";
import { startAt } from "./start-at";
import type { ExcelList } from "./use-excel-list";

const ACCEPT = ".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv";

/** An Excel or CSV list in three steps: the file, its columns, its lines. */
export function ExcelImport({ list, onOpenCustomer }: { list: ExcelList; onOpenCustomer: (id: string) => void }) {
  const t = useTranslations("imports.excel");
  const top = useRef<HTMLDivElement>(null);
  const [asking, setAsking] = useState(false);
  const go = (toStep: () => void) => {
    toStep();
    startAt(top);
  };

  return (
    <div ref={top} tabIndex={-1} className="scroll-mt-4 outline-none">
      {list.step === "file" && (
        <Section title={t("title")}>
          <FilePicker
            label={t("choose")}
            hint={t("hint")}
            privacy={t("privacy")}
            accept={ACCEPT}
            opening={list.opening}
            problem={list.problem}
            onFiles={([file]) => void list.open(file)}
          />
        </Section>
      )}
      {list.step === "columns" && <ExcelColumns list={list} onRestart={() => go(list.reset)} onCheck={() => go(list.toLines)} />}
      {list.step === "lines" && (
        <>
          <ExcelLines list={list} onChangeColumns={() => (list.unsaved ? setAsking(true) : go(list.backToColumns))} onOpenCustomer={onOpenCustomer} />
          <SaveBar list={list} onAgain={() => go(list.reset)} />
        </>
      )}
      <LoseLinesDialog
        open={asking}
        onStay={() => setAsking(false)}
        onLeave={() => {
          setAsking(false);
          go(list.backToColumns);
        }}
      />
    </div>
  );
}
