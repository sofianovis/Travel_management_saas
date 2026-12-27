"use client";

import { createContext, useContext, useEffect, useId, useState, type ReactNode } from "react";
import { useTranslations } from "use-intl";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useBackButton, useUnloadQuestion } from "@/lib/use-back-button";

/*
 * What is typed in a window is never lost (docs/FORMS.md). Every window
 * (dialog.tsx) asks its forms before it closes, whichever way: Escape, the
 * cross, Cancel, a press beside it, or the browser's Back button.
 */

interface FormState {
  /** Something was typed that is not saved. */
  typed: boolean;
  /** Being saved: the window waits for the answer. */
  busy: boolean;
}

/** The forms in one window, by id. */
type Forms = Map<string, FormState>;
const WindowForms = createContext<Forms | null>(null);

/**
 * Tells the window around this form that it holds something not saved
 * (`typed`), or is saving (`busy`). Every form in a window calls it.
 */
export function useTyped(typed: boolean, busy = false) {
  const id = useId();
  const forms = useContext(WindowForms);
  useEffect(() => {
    forms?.set(id, { typed, busy });
    return () => void forms?.delete(id);
  }, [forms, id, typed, busy]);
  useUnloadQuestion(typed || busy);
}

/** A window with a form does not close by a press beside it: that is nearly always a slip. */
export function useHoldsForm(): () => boolean {
  const forms = useContext(WindowForms);
  return () => forms !== null && forms.size > 0;
}

/** Around a window: `children` gets what to call when someone asks to close it. */
export function WindowGuard({ open, onClose, children }: { open: boolean; onClose: () => void; children: (askToClose: () => void) => ReactNode }) {
  const [forms] = useState<Forms>(() => new Map());
  const [asking, setAsking] = useState(false);
  const askToClose = () => {
    const states = [...forms.values()];
    if (states.some(({ busy }) => busy)) return;
    if (states.some(({ typed }) => typed)) setAsking(true);
    else onClose();
  };
  useBackButton(open, askToClose);
  return (
    <WindowForms value={forms}>
      {children(askToClose)}
      <LoseTextDialog
        open={open && asking}
        onStay={() => setAsking(false)}
        onLeave={() => {
          setAsking(false);
          onClose();
        }}
      />
    </WindowForms>
  );
}

export interface LoseDialogProps {
  open: boolean;
  onStay: () => void;
  onLeave: () => void;
}

/** "What you typed is not saved and will be lost." `page`: a page is being left, not a window closed. */
export function LoseTextDialog({ open, page = false, onStay, onLeave }: LoseDialogProps & { page?: boolean }) {
  const t = useTranslations("common.unsaved");
  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && onStay()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t(page ? "leaveTitle" : "closeTitle")}</AlertDialogTitle>
          <AlertDialogDescription>{t("body")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("stay")}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onLeave}>
            {t(page ? "leave" : "close")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
