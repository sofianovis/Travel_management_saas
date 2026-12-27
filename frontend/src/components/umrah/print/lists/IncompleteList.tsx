import type { ReactNode } from "react";
import { useTranslations } from "use-intl";
import { isolatedDay } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { usePaperText } from "@/lib/i18n/use-paper-text";
import type { Unsuitable } from "@/lib/umrah/documents";
import { incompleteFiles, type FileGaps } from "@/lib/umrah/lists";
import { mahramWord } from "@/lib/umrah/mahram";
import { stepOf } from "@/lib/umrah/steps";
import { CELL, HEAD, TABLE, type SheetProps } from "../parts";
import { BookingRows, ListPage, Summary, Traveller } from "./ListPage";

/** For the office: what each booking still has to bring, do or pay. */
export function IncompleteList(sheet: SheetProps) {
  const t = useTranslations("print.umrah.list.incomplete");
  const list = useTranslations("print.umrah.list");
  const print = useTranslations("print.umrah");
  const money = useMoney();
  const gapsText = useGapsText(sheet);
  const files = incompleteFiles(sheet.pkg, sheet.settings);
  return (
    <ListPage
      {...sheet}
      title={t("title")}
      details={<Summary parts={[list("people", { count: files.reduce((sum, { people }) => sum + people.length, 0) })]} />}
    >
      <table style={TABLE}>
        <thead>
          <tr>
            <th style={{ ...HEAD, width: "40%" }}>{print("name")}</th>
            <th style={HEAD}>{t("toDo")}</th>
          </tr>
        </thead>
        {files.map(({ booking, people }) => (
          <BookingRows
            key={booking.id}
            booking={booking}
            columns={2}
            note={
              <>
                {booking.remaining > 0 && (
                  <div style={{ fontWeight: "bold" }}>
                    {t("left", { amount: money(booking.remaining) })}
                    {booking.late && ` · ${t("late", { amount: money(booking.late.amount), date: isolatedDay(booking.late.since) })}`}
                  </div>
                )}
                {people.length === 0 && <div>{t("moneyOnly")}</div>}
              </>
            }
          >
            {people.map((gaps) => (
              <tr key={gaps.pilgrim.id} style={{ breakInside: "avoid" }}>
                <td style={CELL}>
                  <Traveller person={gaps.pilgrim} />
                </td>
                <td style={CELL}>
                  {gapsText(gaps).map((line, i) => (
                    <div key={i}>{line}</div>
                  ))}
                </td>
              </tr>
            ))}
          </BookingRows>
        ))}
      </table>
    </ListPage>
  );
}

/** What one pilgrim lacks, a line for each matter. */
function useGapsText({ pkg }: SheetProps): (gaps: FileGaps) => ReactNode[] {
  const t = useTranslations("print.umrah.list.incomplete");
  const common = useTranslations("common");
  const labels = useTranslations("labels");
  const mahramWords = useTranslations("umrah.mahram");
  const paperText = usePaperText();
  return ({ pilgrim, documents, steps, mahram }) => {
    const names = (list: FileGaps["documents"]) => list.map(({ document }) => labels(`pilgrimDocument.${document}`)).join(common("comma"));
    const missing = documents.filter(({ state }) => state === "missing");
    // One reason often spoils several papers: a passport to renew, its copy and its dates.
    const reasons = [...new Set(documents.flatMap(({ reason }): Unsuitable[] => (reason ? [reason] : [])))];
    const stepText = (step: FileGaps["steps"][number]) => {
      const { state } = stepOf(pilgrim, step);
      const name = labels(`followUpStep.${step}`);
      return state === "todo" ? name : t("stepState", { step: name, state: labels(`stepState.${state}`) });
    };
    return [
      missing.length > 0 && t("documents", { list: names(missing) }),
      ...reasons.map((reason) =>
        t.rich("unsuitable", { documents: names(documents.filter((d) => d.reason === reason)), reason: () => paperText(reason, pilgrim) }),
      ),
      steps.length > 0 && t("steps", { list: steps.map(stepText).join(common("comma")) }),
      mahram && mahramWords(`${mahramWord(pilgrim, pkg)}.${pilgrim.mahramRelation ? "left" : "missing"}`),
    ].filter(Boolean);
  };
}
