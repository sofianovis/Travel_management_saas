import { useCallback, useState } from "react";

/** Wider than a scrollbar: the shorter list may take it away, which must not bring the table back at once. */
const MARGIN = 20;

/**
 * Whether a box has no room for a table (CardTable turns into cards at the
 * same 48rem): `[ref of the box, answer]`. For a list that shows something
 * else then, instead of drawing the whole table to hide it. Null until it is
 * measured, before anything is painted. The answer waits while a field in the
 * box holds text not saved (Cell): the change would lose it.
 */
export function useNarrow(rem = 48) {
  const [narrow, setNarrow] = useState<boolean | null>(null);
  const box = useCallback(
    (element: HTMLDivElement | null) => {
      if (!element) return;
      const measure = () => {
        if (element.querySelector("[data-own-escape]")) return;
        const limit = rem * parseFloat(getComputedStyle(document.documentElement).fontSize);
        setNarrow((was) => element.clientWidth < limit + (was ? MARGIN : 0));
      };
      measure();
      const size = new ResizeObserver(measure);
      size.observe(element);
      // Once the field is saved, or given back.
      const fields = new MutationObserver(measure);
      fields.observe(element, { subtree: true, attributeFilter: ["data-own-escape"] });
      return () => {
        size.disconnect();
        fields.disconnect();
      };
    },
    [rem],
  );
  return [box, narrow] as const;
}
