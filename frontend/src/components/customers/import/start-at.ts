import type { RefObject } from "react";

/**
 * Once the next step is on screen, brings its top into view (the button that
 * leads to it is often far below, above all on a phone) and tells screen
 * readers about it. The element needs `tabIndex={-1}`.
 */
export function startAt(element: RefObject<HTMLElement | null>) {
  requestAnimationFrame(() => {
    element.current?.focus({ preventScroll: true });
    element.current?.scrollIntoView({ block: "start" });
  });
}
