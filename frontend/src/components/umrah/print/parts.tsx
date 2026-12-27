import type { CSSProperties, ReactNode } from "react";
import type { AgencySettings, Pilgrim, UmrahPackageDetail } from "@/lib/api/types";
import { dayFirst } from "@/lib/format";

/** Pieces shared by the printed Umrah documents. Styles are inline (see PrintSheet). */

export type SheetProps = { pkg: UmrahPackageDetail; settings?: AgencySettings; logo: string | null };

export const TABLE: CSSProperties = { width: "100%", borderCollapse: "collapse", fontSize: 12, marginBottom: 12 };
export const CELL: CSSProperties = { border: "1px solid #111", padding: "4px 6px" };
export const HEAD: CSSProperties = { ...CELL, background: "#eee", fontWeight: "bold", textAlign: "center" };
export const CENTER: CSSProperties = { ...CELL, textAlign: "center" };

export const dateTime = (date: string | null, time: string | null) =>
  date ? (
    <bdi dir="ltr" style={{ whiteSpace: "nowrap" }}>
      {[dayFirst(date), time].filter(Boolean).join(" ")}
    </bdi>
  ) : (
    "—"
  );

/** The name on file, with the one in the passport under it. */
export function PersonName({ person }: { person: Pick<Pilgrim, "name" | "nameLatin"> }) {
  return (
    <>
      <bdi>{person.name}</bdi>
      {person.nameLatin && (
        <div style={{ fontWeight: "normal" }}>
          <bdi>{person.nameLatin}</bdi>
        </div>
      )}
    </>
  );
}

export type PairRow = [string, ReactNode, string, ReactNode];

/** Any number of label/value pairs, two per row. */
export function pairRows(pairs: Array<[string, ReactNode]>): PairRow[] {
  return Array.from({ length: Math.ceil(pairs.length / 2) }, (_, i) => [...pairs[2 * i], ...(pairs[2 * i + 1] ?? ["", ""])] as PairRow);
}

/** Two label/value pairs per row; a pair without a label leaves its place to the first one. */
export function PairTable({ rows }: { rows: PairRow[] }) {
  return (
    <table style={{ ...TABLE, tableLayout: "fixed", overflowWrap: "anywhere" }}>
      <colgroup>
        {["18%", "32%", "18%", "32%"].map((width, i) => (
          <col key={i} style={{ width }} />
        ))}
      </colgroup>
      <tbody>
        {rows.map(([label1, value1, label2, value2], i) => (
          <tr key={i} style={{ breakInside: "avoid" }}>
            <td style={HEAD}>{label1}</td>
            <td style={CELL} colSpan={label2 ? 1 : 3}>
              {value1}
            </td>
            {label2 && (
              <>
                <td style={HEAD}>{label2}</td>
                <td style={CELL}>{value2}</td>
              </>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Rows under column titles. */
export function GridTable({ heads, rows }: { heads: string[]; rows: Array<{ key: string; cells: ReactNode[] }> }) {
  return (
    <table style={TABLE}>
      <thead>
        <tr>
          {heads.map((head) => (
            <th key={head} style={HEAD}>
              {head}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ key, cells }) => (
          <tr key={key} style={{ breakInside: "avoid" }}>
            {cells.map((cell, i) => (
              <td key={i} style={{ ...CENTER, verticalAlign: "top" }}>
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Signatures({ first, second }: { first: string; second: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-around", marginTop: 30, fontWeight: "bold", fontSize: 13, breakInside: "avoid" }}>
      {[first, second].map((label) => (
        <div key={label} style={{ textAlign: "center" }}>
          <p style={{ marginBottom: 40 }}>{label}</p>
          <p style={{ color: "#999" }}>................................</p>
        </div>
      ))}
    </div>
  );
}
