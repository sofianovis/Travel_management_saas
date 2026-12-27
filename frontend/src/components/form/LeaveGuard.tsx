"use client";

import { useEffect, useEffectEvent, useState, type ComponentType } from "react";
import { LoseTextDialog, type LoseDialogProps } from "@/components/ui/window-guard";
import { useRouter } from "next/navigation";
import { backButton } from "@/lib/back-button";
import { setLeaveQuestion, useBackButton, useGoTo, useUnloadQuestion } from "@/lib/use-back-button";

const LosePage = (props: LoseDialogProps) => <LoseTextDialog page {...props} />;

/**
 * Asks before a page with unsaved text is left (windows have their own
 * question: window-guard.tsx): by a link of the application, the search, the
 * browser's Back button, and, in the browser's own words, on closing or
 * reloading. `Question`: other words than "what you typed will be lost".
 */
export function LeaveGuard({ active, Question = LosePage }: { active: boolean; Question?: ComponentType<LoseDialogProps> }) {
  const goTo = useGoTo();
  const router = useRouter();
  const [leave, setLeave] = useState<{ go: () => unknown } | null>(null);

  useUnloadQuestion(active);
  // Opened in a tab of its own, the page has none before it: the home page then.
  const goBack = () => backButton().goBack() || backButton().leave(() => router.replace("/"));
  useBackButton(active, () => setLeave({ go: goBack }));
  useEffect(() => {
    if (!active) return;
    setLeaveQuestion((go) => setLeave({ go }));
    return () => setLeaveQuestion(null);
  }, [active]);

  const follow = useEffectEvent(goTo);
  useEffect(() => {
    if (!active) return;
    // Before the link's own handler, which would change the page at once.
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      const elsewhere = event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey;
      if (!link || elsewhere || link.target === "_blank" || link.origin !== location.origin || link.pathname === location.pathname) return;
      event.preventDefault();
      event.stopPropagation();
      follow(link.pathname + link.search);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [active]);

  return (
    <Question
      open={leave !== null}
      onStay={() => setLeave(null)}
      onLeave={() => {
        setLeave(null);
        leave?.go();
      }}
    />
  );
}
