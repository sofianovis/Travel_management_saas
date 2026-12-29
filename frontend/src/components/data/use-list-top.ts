import { useRef } from "react";

/**
 * Brings a list back to its first row when what it shows changes (a search,
 * a filter, a page) while its start is out of sight above the screen.
 * Returns the ref for the list's section, and what to call with the change.
 */
export function useListTop() {
  const ref = useRef<HTMLElement>(null);
  const toTop = () => {
    const section = ref.current;
    if (section && section.getBoundingClientRect().top < 0) section.scrollIntoView({ block: "start" });
  };
  return [ref, toTop] as const;
}
