import { useEffect, useRef } from "react";

/**
 * Writes the height of a bar that stays at the top of a section on that
 * section, as `--bar`: what stays or scrolls under the bar starts below it,
 * however many lines the bar takes. Returns the ref for the bar, which must
 * be inside a <section>.
 */
export function useBarHeight() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bar = ref.current;
    const section = bar?.closest("section");
    if (!bar || !section) return;
    const observer = new ResizeObserver(() => section.style.setProperty("--bar", `${bar.offsetHeight}px`));
    observer.observe(bar);
    return () => observer.disconnect();
  }, []);
  return ref;
}
