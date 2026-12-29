import type { CSSProperties, ReactNode } from "react";

/**
 * Pieces shared by the badges and the labels: small cards laid out to the
 * millimetre on A4 pages ("sheets" in lib/print-document.ts). Styles are
 * inline (see PrintSheet).
 */

export const INK = "#1F2937";
export const PALE = "#4b5563";
export const mm = (size: number) => `${size}mm`;
export const pt = (size: number) => `${size}pt`;

export const BLOCK: CSSProperties = { margin: 0, lineHeight: 1.25, overflowWrap: "anywhere" };
/** Cut at its end when too long. The room below is for the tails of the Arabic letters, which would be cut too. */
export const ONE_LINE: CSSProperties = {
  ...BLOCK,
  overflow: "hidden",
  whiteSpace: "nowrap",
  textOverflow: "ellipsis",
  paddingBottom: "0.2em",
  marginBottom: "-0.2em",
};
/** Drawn over the neighbour's line: one cut for two cards. */
export const CUT_LINE: CSSProperties = { outline: "0.2mm dashed #9ca3af" };

/**
 * One A4 page with its cards in the middle; one that is not full keeps its empty rows, or the
 * cards would slide off the stickers. `fromLeft`: the first card is at the top left in
 * every language, to count the stickers already used on a sheet; each card then sets its own direction.
 */
export function CardPage({
  width,
  height,
  columns,
  rows,
  fromLeft,
  children,
}: {
  width: number;
  height: number;
  columns: number;
  rows: number;
  fromLeft?: boolean;
  children: ReactNode;
}) {
  return (
    <div style={{ width: "210mm", height: "297mm", display: "grid", placeContent: "center", breakAfter: "page", overflow: "hidden" }}>
      <div
        dir={fromLeft ? "ltr" : undefined}
        style={{ display: "grid", gridTemplateColumns: `repeat(${columns}, ${mm(width)})`, gridTemplateRows: `repeat(${rows}, ${mm(height)})` }}
      >
        {children}
      </div>
    </div>
  );
}

/** The value is cut in its own direction: the end of an Arabic name, not its beginning, in a French line too. */
export function Line({ label, value, size }: { label: string; value: string | null; size: number }) {
  return (
    <p style={{ ...BLOCK, display: "flex", gap: "0.35em", fontSize: pt(size) }}>
      <span style={{ flex: "none", color: PALE }}>{label}</span>
      <bdi style={{ ...ONE_LINE, minWidth: 0, fontWeight: "bold" }}>{value}</bdi>
    </p>
  );
}

/** A phone number, never cut in two. */
export const Phone = ({ number }: { number: string }) => (
  <bdi dir="ltr" style={{ whiteSpace: "nowrap" }}>
    {number}
  </bdi>
);

/** The bus, in a frame. */
export const Bus = ({ children, size }: { children: ReactNode; size: number }) => (
  <p
    style={{
      ...BLOCK,
      flex: "none",
      border: `0.4mm solid ${INK}`,
      borderRadius: "1.5mm",
      padding: "0.6mm 2mm",
      fontWeight: "bold",
      fontSize: pt(size),
    }}
  >
    {children}
  </p>
);
