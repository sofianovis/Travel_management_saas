"use client";

import { useSyncExternalStore } from "react";
import { Loader2, RotateCw } from "lucide-react";
import { useTranslations } from "use-intl";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { dayFirst, formatDateTime, isolated } from "@/lib/format";
import { currentQuestion, subscribeQuestions, type Question } from "@/lib/saving/questions";

/**
 * The questions of a save in progress, over the window that started it: no
 * answer came, or a colleague changed the same thing (docs/SAVING.md).
 */
export function SaveQuestions() {
  const question = useSyncExternalStore(subscribeQuestions, currentQuestion, () => null);
  return (
    <AlertDialog open={question !== null}>
      {question && (
        <AlertDialogContent
          key={`${question.kind}-${question.id}`}
          className={question.kind === "changed" ? "data-[size=default]:sm:max-w-xl" : "data-[size=default]:sm:max-w-md"}
          // Only an answer closes it. Going back is one, and loses nothing.
          onEscapeKeyDown={(event) => {
            event.preventDefault();
            if (question.kind === "changed" && question.hasWindow) question.answer("back");
          }}
          // Back to the window that asked: its button was disabled while saving, and lost the focus.
          onCloseAutoFocus={(event) => {
            const dialog = [...document.querySelectorAll<HTMLElement>('[data-slot="dialog-content"]')].at(-1);
            if (!dialog) return;
            event.preventDefault();
            dialog.focus({ preventScroll: true });
          }}
        >
          {question.kind === "unsure" ? <Unsure question={question} /> : <Changed question={question} />}
        </AlertDialogContent>
      )}
    </AlertDialog>
  );
}

type Of<K extends Question["kind"]> = { question: Extract<Question, { kind: K }> };

function Unsure({ question: { tries, busy, answer } }: Of<"unsure">) {
  const t = useTranslations("common.saving");
  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>{t("unsureTitle")}</AlertDialogTitle>
        <AlertDialogDescription aria-live="polite">{tries > 1 ? t("stillUnsure") : t("unsure")}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <Button type="button" variant="outline" disabled={busy} onClick={() => answer("leave")}>
          {t("leave")}
        </Button>
        <Button type="button" disabled={busy} onClick={() => answer("again")}>
          {busy ? <Loader2 className="animate-spin" aria-hidden /> : <RotateCw aria-hidden />} {t("again")}
        </Button>
      </AlertDialogFooter>
    </>
  );
}

function Changed({ question: { conflict, hasWindow, answer } }: Of<"changed">) {
  const t = useTranslations("common.saving");
  const { changed, mine, names } = conflict;
  const nameOf = (field: string) => {
    const name = names[field];
    return typeof name === "string" ? { label: name, text: plainText } : (name ?? null);
  };
  /** A value people can read; null when it says nothing to them (a file, a list). */
  const written = (field: string, value: unknown) => {
    if (value === null || value === undefined || value === "") return t("nothing");
    return nameOf(field)?.text?.(value) ?? null;
  };
  // A field without a name (a full name beside its parts) is left out, unless it is all there is.
  const named = changed.changes.filter(({ field }) => nameOf(field) !== null);
  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>{t("changedTitle")}</AlertDialogTitle>
        <AlertDialogDescription>{t("changed")}</AlertDialogDescription>
      </AlertDialogHeader>
      {named.length === 0 ? (
        <p className="rounded-lg border bg-muted/50 p-3 text-sm">{changed.message}</p>
      ) : (
        <ul className="divide-y rounded-lg border bg-muted/50 text-sm">
          {named.map(({ field, by, own, at }) => {
            const [now, yours] = [written(field, changed.current[field]), written(field, mine[field])];
            const time = at && isolated(formatDateTime(at));
            return (
              <li key={field} className="space-y-1 p-3">
                <p className="font-bold">{nameOf(field)?.label}</p>
                {time && (own || by) && (
                  <p className="text-xs text-muted-foreground">
                    {own ? t("changedByYou", { time }) : t("changedBy", { name: isolated(by ?? ""), time })}
                  </p>
                )}
                {now !== null && yours !== null && (
                  <>
                    <p className="break-words">
                      <span className="text-muted-foreground">{t("now")}</span> <bdi>{now}</bdi>
                    </p>
                    <p className="break-words">
                      <span className="text-muted-foreground">{t("yours")}</span> <bdi>{yours}</bdi>
                    </p>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <AlertDialogFooter className="sm:flex-wrap">
        {hasWindow && (
          <Button type="button" variant="ghost" onClick={() => answer("back")}>
            {t("back")}
          </Button>
        )}
        <Button type="button" variant="outline" onClick={() => answer("theirs")}>
          {t("theirs")}
        </Button>
        <Button type="button" onClick={() => answer("mine")}>
          {t("mine")}
        </Button>
      </AlertDialogFooter>
    </>
  );
}

const plainText = (value: unknown): string | null => {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const text = String(value);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? dayFirst(text) : text;
};
