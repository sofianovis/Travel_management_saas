import { useState, useSyncExternalStore, type DragEvent } from "react";

/**
 * Moving people with the mouse, from one room to another. A phone keeps its
 * own way: the window "Choose the room", which the keyboard uses too.
 */

/** Our own type of data: a text field must not take the people dropped on it. */
const DRAGGED = "application/x-pilgrims";

const MOUSE = "(pointer: fine)";
const subscribe = (onChange: () => void) => {
  const query = window.matchMedia(MOUSE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};
/** Holding a finger on a row scrolls or selects: rows are dragged with a mouse only. */
const useMouse = () =>
  useSyncExternalStore(
    subscribe,
    () => window.matchMedia(MOUSE).matches,
    () => false,
  );

/** What makes a row draggable; `start` and `end` say who is being moved. */
export function useDragged({ start, end }: { start: () => void; end: () => void }) {
  if (!useMouse()) return null;
  return {
    draggable: true,
    onDragStart: (e: DragEvent) => {
      e.dataTransfer.setData(DRAGGED, "");
      e.dataTransfer.effectAllowed = "move";
      // The page changes once the browser has taken its picture of the row: sooner, it may drop it at once.
      setTimeout(start);
    },
    onDragEnd: end,
  };
}

/** A place where people can be dropped; `onDrop` is null when they cannot. `over`: they are above it. */
export function useDrop(onDrop: (() => void) | null) {
  const [over, setOver] = useState(false);
  return {
    over: over && onDrop !== null,
    target: {
      onDragOver: (e: DragEvent) => {
        if (!onDrop) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        setOver(true);
      },
      onDragLeave: (e: DragEvent) => {
        // Going over something inside it is not leaving.
        if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) setOver(false);
      },
      onDrop: (e: DragEvent) => {
        setOver(false);
        if (!onDrop) return;
        e.preventDefault();
        onDrop();
      },
    },
  };
}
