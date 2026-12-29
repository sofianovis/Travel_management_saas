import { useEffect, useEffectEvent } from "react";
import { useRouter } from "next/navigation";
import { backButton } from "./back-button";

/** Holds the browser's Back button while `open`: it calls `onBack` instead of leaving the page. */
export function useBackButton(open: boolean, onBack: () => void) {
  const press = useEffectEvent(onBack);
  useEffect(() => {
    if (open) return backButton().hold(() => press());
  }, [open]);
}

/** The browser's own question before the page is closed or loaded again. */
export function useUnloadQuestion(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [active]);
}

/** Set by a page that holds unsaved text (LeaveGuard): asks, then goes. */
let leaveQuestion: ((go: () => void) => void) | null = null;

export function setLeaveQuestion(ask: typeof leaveQuestion) {
  leaveQuestion = ask;
}

/** Does something that takes the page away (signing out), after the question when it holds unsaved text. */
export function askToLeave(go: () => void) {
  if (leaveQuestion) leaveQuestion(go);
  else go();
}

/** Goes to another page of the application, from a window too; use it in place of `router.push`. */
export function useGoTo(): (url: string) => void {
  const router = useRouter();
  return (url) => askToLeave(() => backButton().leave(() => router.push(url)));
}
