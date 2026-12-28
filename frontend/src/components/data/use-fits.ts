import { useEffect, useRef, useState } from "react";

/**
 * Whether the table in a box has room for all its columns: `[ref of the box, answer]`.
 * One that has not scrolls sideways in a box of its own, and there the column
 * names cannot stay at the top of the screen.
 */
export function useFits() {
  const box = useRef<HTMLDivElement>(null);
  const [fits, setFits] = useState(false);
  useEffect(() => {
    const outer = box.current;
    const table = outer?.querySelector("table");
    if (!outer || !table) return;
    const observer = new ResizeObserver(() => setFits(table.offsetWidth <= outer.clientWidth));
    observer.observe(outer);
    observer.observe(table);
    return () => observer.disconnect();
  }, []);
  return [box, fits] as const;
}
