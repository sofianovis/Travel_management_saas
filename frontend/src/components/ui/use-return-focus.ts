"use client";

import { useRef } from "react";

/** Id of the page's main area (AppShell), the fallback when the opener is gone. */
export const MAIN_ID = "main";

interface AutoFocusHandlers {
  onOpenAutoFocus?: (event: Event) => void;
  onCloseAutoFocus?: (event: Event) => void;
}

/** What opened each window, to go further back when a window took the place of another. */
const openers = new WeakMap<Element, Opener>();

interface Opener {
  element: Element | null;
  /** The window it was in, which may close before this one. */
  within: Element | null;
}

/** Where the focus is as a window opens. In a menu, which is about to go: the button that opened the menu. */
function currentOpener(): Opener {
  const active = document.activeElement;
  const menuButton = active?.closest("[role=menu]")?.getAttribute("aria-labelledby");
  const element = (menuButton && document.getElementById(menuButton)) || active;
  return { element, within: element?.closest("[role=dialog],[role=alertdialog]") ?? null };
}

/** The nearest opener still on the page; null when all are gone (a deleted booking, a page change). */
function stillThere(opener: Opener | null | undefined): HTMLElement | null {
  while (opener) {
    const { element, within } = opener;
    if (element instanceof HTMLElement && element.isConnected && element !== document.body) return element;
    opener = within && openers.get(within);
  }
  return null;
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
  const opener = useRef<Opener | null>(null);
  return {
    onOpenAutoFocus: (event) => {
      opener.current = currentOpener();
      if (event.target instanceof Element) openers.set(event.target, opener.current);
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
      const target = stillThere(opener.current) ?? document.getElementById(MAIN_ID);
      target?.focus({ preventScroll: true });
    },
  };
}
