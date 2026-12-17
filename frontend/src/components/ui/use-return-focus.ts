"use client";

import { useRef } from "react";

/** Id of the page's main area (AppShell), the fallback when the opener is gone. */
export const MAIN_ID = "main";

interface AutoFocusHandlers {
  onOpenAutoFocus?: (event: Event) => void;
  onCloseAutoFocus?: (event: Event) => void;
}

/**
 * Gives focus back to whatever opened a dialog. Radix does this only for
 * dialogs with a `Trigger`; ours are opened from state, so without it the
 * keyboard position was lost on every close.
 *
 * To start in a certain field, mark it `data-autofocus`. (React's own
 * `autoFocus` moves the focus before this can note where it came from.)
 */
export function useReturnFocus({ onOpenAutoFocus, onCloseAutoFocus }: AutoFocusHandlers): Required<AutoFocusHandlers> {
  const opener = useRef<Element | null>(null);
  return {
    onOpenAutoFocus: (event) => {
      opener.current = document.activeElement;
      onOpenAutoFocus?.(event);
      const field = event.target instanceof Element && event.target.querySelector<HTMLElement>("[data-autofocus]");
      if (event.defaultPrevented || !field) return;
      event.preventDefault();
      field.focus();
    },
    onCloseAutoFocus: (event) => {
      onCloseAutoFocus?.(event);
      if (event.defaultPrevented) return;
      event.preventDefault();
      // The opener may have gone with its row (a deleted booking, a page change).
      const element = opener.current;
      const target = element instanceof HTMLElement && element.isConnected && element !== document.body ? element : document.getElementById(MAIN_ID);
      target?.focus({ preventScroll: true });
    },
  };
}
