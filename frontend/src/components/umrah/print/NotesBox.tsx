import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import type { Pilgrim } from "@/lib/api/types";
import { isolated } from "@/lib/format";

export interface PeopleNote {
  key: string;
  /** With the number of people: their names open under it. */
  text: string;
  people: readonly Pilgrim[];
}

/** What a print will come out without. Nothing holds it back; `onFill` opens the programme when that is where it is typed. */
export function NotesBox({ notes, lists, onFill }: { notes: readonly string[]; lists: readonly PeopleNote[]; onFill?: () => void }) {
  const t = useTranslations("umrah.printing.missing");
  const common = useTranslations("common");
  const shown = lists.filter(({ people }) => people.length > 0);
  if (notes.length + shown.length === 0) return null;
  return (
    <div className="max-w-xl space-y-3 rounded-xl border border-orange-200 bg-orange-50 p-4 text-sm text-orange-800">
      {notes.map((note) => (
        <p key={note} className="font-bold">
          {note}
        </p>
      ))}
      {onFill && (
        <Button variant="outline" size="sm" onClick={onFill} className="max-md:h-11">
          {t("fill")}
        </Button>
      )}
      {shown.map(({ key, text, people }) => (
        <details key={key}>
          <summary className="cursor-pointer">{text}</summary>
          <p className="pt-1 text-xs">{people.map((p) => isolated(p.name)).join(common("comma"))}</p>
        </details>
      ))}
    </div>
  );
}
