"use client";

import { useEffect, useEffectEvent, useId, type ReactNode } from "react";
import { generatePDF } from "@/lib/pdfGenerator";

/**
 * Prints its children: renders them off screen, hands them to the print
 * window, then calls `onDone`. Style the children inline, because only the
 * HTML is copied to that window.
 */
export function PrintSheet({ title, ready, onDone, children }: { title: string; ready: boolean; onDone: () => void; children: ReactNode }) {
  const id = useId();

  const print = useEffectEvent(async () => {
    await generatePDF(id, title);
    onDone();
  });
  // Waits for `ready` (e.g. the agency's details), so nothing prints half filled.
  useEffect(() => {
    if (!ready) return;
    // A timer, so React's double effect run in development prints once.
    const timer = setTimeout(() => void print(), 0);
    return () => clearTimeout(timer);
  }, [ready]);

  return (
    <div id={id} aria-hidden className="pointer-events-none fixed top-0 left-0 -z-50 w-[800px] opacity-0" dir="rtl">
      {children}
    </div>
  );
}
